/**
 * Live provider: calls the Anthropic Messages API with the caller's own key.
 * Nothing here reads a key from the environment or the bundle; the client is
 * injected by the caller (see settings.ts).
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { AI_MODEL, EFFORT_COMMAND, EFFORT_QUICK, MAX_TOOL_ITERATIONS } from './config';
import { AIFormatError, AIRefusalError, AITruncatedError } from './errors';
import { SubtaskPlanSchema, type Subtask } from './schemas';
import {
  BREAKDOWN_SYSTEM_PROMPT,
  COMMAND_SYSTEM_PROMPT,
  SUMMARY_SYSTEM_PROMPT,
  boardToText,
  breakdownPrompt,
  commandPrompt,
} from './prompts';
import type { AIProvider, CommandResult } from './provider';
import { TOOL_DEFINITIONS, createToolSession, runTool } from './tools';

type Message = Anthropic.Message;

/** Throws for stop reasons that make the content unusable. */
function assertUsable(message: Message): void {
  if (message.stop_reason === 'refusal') throw new AIRefusalError();
  if (message.stop_reason === 'max_tokens') throw new AITruncatedError();
}

function textOf(content: Message['content']): string {
  return content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();
}

/** Builds a live provider for the visitor's key. Loaded lazily so demo visitors never download the SDK. */
export function createLiveProviderFromKey(apiKey: string): AIProvider {
  // The key stays in this browser and is sent only to api.anthropic.com by the SDK.
  return createLiveProvider(new Anthropic({ apiKey, dangerouslyAllowBrowser: true }));
}

export function createLiveProvider(client: Anthropic): AIProvider {
  return {
    mode: 'live',

    async runCommand({ message, board, signal }): Promise<CommandResult> {
      const session = createToolSession(board);
      const messages: Anthropic.MessageParam[] = [
        { role: 'user', content: commandPrompt(board, message) },
      ];
      let reply = '';

      for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
        const response = await client.messages.create(
          {
            model: AI_MODEL,
            max_tokens: 16000,
            system: COMMAND_SYSTEM_PROMPT,
            tools: TOOL_DEFINITIONS,
            output_config: { effort: EFFORT_COMMAND },
            messages,
          },
          { signal },
        );
        assertUsable(response);

        // Keep the whole assistant turn (including any thinking blocks) so the next request is valid.
        messages.push({ role: 'assistant', content: response.content });
        reply = textOf(response.content) || reply;

        const toolUses = response.content.filter(
          (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
        );
        if (toolUses.length === 0) {
          return { reply, proposals: session.proposals, truncated: false };
        }

        messages.push({
          role: 'user',
          content: toolUses.map((toolUse) => {
            const result = runTool(session, toolUse.name, toolUse.input);
            return {
              type: 'tool_result' as const,
              tool_use_id: toolUse.id,
              content: result.content,
              is_error: result.isError,
            };
          }),
        });
      }

      return {
        reply: reply || 'Stopped after the maximum number of steps. Review what was proposed so far.',
        proposals: session.proposals,
        truncated: true,
      };
    },

    async breakDown({ card, board, signal }): Promise<Subtask[]> {
      const response = await client.messages.parse(
        {
          model: AI_MODEL,
          max_tokens: 2000,
          system: BREAKDOWN_SYSTEM_PROMPT,
          output_config: {
            effort: EFFORT_QUICK,
            format: zodOutputFormat(SubtaskPlanSchema),
          },
          messages: [{ role: 'user', content: breakdownPrompt(card, board) }],
        },
        { signal },
      );
      assertUsable(response);
      // Re-validate: the structured output guarantees the shape, not every constraint.
      const plan = SubtaskPlanSchema.safeParse(response.parsed_output);
      if (!plan.success) throw new AIFormatError();
      return plan.data.subtasks;
    },

    async streamSummary({ board, signal, onText }): Promise<string> {
      const stream = client.messages.stream(
        {
          model: AI_MODEL,
          max_tokens: 1024,
          system: SUMMARY_SYSTEM_PROMPT,
          output_config: { effort: EFFORT_QUICK },
          messages: [{ role: 'user', content: `Board data:\n${boardToText(board)}` }],
        },
        { signal },
      );
      stream.on('text', (delta) => onText(delta));
      const message = await stream.finalMessage();
      assertUsable(message);
      return textOf(message.content);
    },
  };
}

