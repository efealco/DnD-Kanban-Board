/* eslint-disable @typescript-eslint/no-explicit-any -- request bodies are inspected loosely in these tests */
import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { createSeedBoard } from '../board/seed';
import { createLiveProvider } from './live';
import { describeAIError } from './errors';
import { AI_MODEL, MAX_TOOL_ITERATIONS } from './config';

type Block = Record<string, unknown>;
/** Loose view of a request body; the tests only inspect the fields they assert on. */
type RequestLog = Array<{ [key: string]: any }>;

function message(content: Block[], stop_reason: string = 'end_turn') {
  return { id: 'msg_test', type: 'message', role: 'assistant', model: AI_MODEL, content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
}

const text = (value: string): Block => ({ type: 'text', text: value });
const toolUse = (name: string, input: unknown, id = `toolu_${name}`): Block => ({ type: 'tool_use', id, name, input });

/** Builds a client whose `messages` namespace is driven by the given fakes. */
function fakeClient(overrides: Partial<Record<'create' | 'parse' | 'stream', unknown>>) {
  return {
    messages: {
      create: overrides.create ?? vi.fn(),
      parse: overrides.parse ?? vi.fn(),
      stream: overrides.stream ?? vi.fn(),
    },
  } as unknown as Anthropic;
}

/** Returns the scripted responses in order and keeps a copy of each request as it was sent. */
function recordingCreate(requests: RequestLog, responses: Array<ReturnType<typeof message>>) {
  return vi.fn(async (params: Record<string, unknown>) => {
    requests.push(structuredClone(params));
    return responses.shift();
  });
}

function fakeStream(deltas: string[], final: ReturnType<typeof message>) {
  const listeners: Array<(delta: string) => void> = [];
  return {
    on(_event: string, listener: (delta: string) => void) {
      listeners.push(listener);
      return this;
    },
    async finalMessage() {
      for (const delta of deltas) for (const listener of listeners) listener(delta);
      return final;
    },
  };
}

const board = () => createSeedBoard(new Date('2026-12-19T12:00:00Z'));

describe('live command loop', () => {
  it('runs a tool round trip and returns proposals for review', async () => {
    const requests: RequestLog = [];
    const create = recordingCreate(requests, [
      message([toolUse('move_card', { card_id: 'card-2', column_id: 'done' })], 'tool_use'),
      message([text('Moved the onboarding guide to Done.')]),
    ]);
    const provider = createLiveProvider(fakeClient({ create }));

    const result = await provider.runCommand({ message: 'move docs to done', board: board() });

    expect(result.reply).toBe('Moved the onboarding guide to Done.');
    expect(result.truncated).toBe(false);
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].action).toEqual({ type: 'move_card', cardId: 'card-2', columnId: 'done', position: Number.MAX_SAFE_INTEGER });

    const [firstCall, secondCall] = requests;
    expect(firstCall.model).toBe(AI_MODEL);
    expect(firstCall.output_config).toEqual({ effort: 'medium' });
    expect(firstCall).not.toHaveProperty('thinking');
    expect(firstCall).not.toHaveProperty('temperature');
    expect(firstCall.tools.length).toBe(5);
    // The second request must return the tool result with the matching id.
    expect(secondCall.messages.at(-1)).toMatchObject({
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: 'toolu_move_card', is_error: false }],
    });
  });

  it('feeds validation errors back to the model as error results', async () => {
    const requests: RequestLog = [];
    const create = recordingCreate(requests, [
      message([toolUse('create_card', { title: '', column_id: 'todo' })], 'tool_use'),
      message([text('I could not add that card.')]),
    ]);
    const provider = createLiveProvider(fakeClient({ create }));

    const result = await provider.runCommand({ message: 'add blank card', board: board() });

    expect(result.proposals).toHaveLength(0);
    const feedback = requests[1].messages.at(-1).content[0];
    expect(feedback.is_error).toBe(true);
    expect(feedback.content).toContain('title');
  });

  it('stops at the iteration limit and reports a truncated result', async () => {
    const create = vi.fn().mockResolvedValue(message([toolUse('list_cards', {})], 'tool_use'));
    const provider = createLiveProvider(fakeClient({ create }));

    const result = await provider.runCommand({ message: 'loop forever', board: board() });

    expect(create).toHaveBeenCalledTimes(MAX_TOOL_ITERATIONS);
    expect(result.truncated).toBe(true);
  });

  it('throws a typed error on refusal and on max_tokens', async () => {
    const refusal = createLiveProvider(fakeClient({ create: vi.fn().mockResolvedValue(message([], 'refusal')) }));
    await expect(refusal.runCommand({ message: 'x', board: board() })).rejects.toThrow('declined');

    const cut = createLiveProvider(fakeClient({ create: vi.fn().mockResolvedValue(message([text('partial')], 'max_tokens')) }));
    await expect(cut.runCommand({ message: 'x', board: board() })).rejects.toThrow('cut off');
  });

  it('passes the abort signal to the SDK', async () => {
    const create = vi.fn().mockResolvedValue(message([text('ok')]));
    const controller = new AbortController();
    await createLiveProvider(fakeClient({ create })).runCommand({ message: 'x', board: board(), signal: controller.signal });
    expect(create.mock.calls[0][1]).toEqual({ signal: controller.signal });
  });
});

describe('live structured breakdown', () => {
  it('returns validated subtasks from parsed_output', async () => {
    const parse = vi.fn().mockResolvedValue({
      ...message([text('{}')]),
      parsed_output: {
        subtasks: [
          { title: 'Write the outline', description: 'Agree on sections.' },
          { title: 'Draft the body', description: 'First pass.' },
          { title: 'Review', description: 'Get feedback.' },
        ],
      },
    });
    const provider = createLiveProvider(fakeClient({ parse }));

    const subtasks = await provider.breakDown({ card: board().cards['card-2'], board: board() });

    expect(subtasks.map((subtask) => subtask.title)).toEqual(['Write the outline', 'Draft the body', 'Review']);
    expect(parse.mock.calls[0][0].output_config.effort).toBe('low');
    expect(parse.mock.calls[0][0].output_config.format).toBeDefined();
  });

  it('rejects a missing or out-of-range structured answer', async () => {
    const missing = createLiveProvider(fakeClient({ parse: vi.fn().mockResolvedValue({ ...message([]), parsed_output: null }) }));
    await expect(missing.breakDown({ card: board().cards['card-1'], board: board() })).rejects.toThrow('unexpected format');

    const tooFew = createLiveProvider(
      fakeClient({ parse: vi.fn().mockResolvedValue({ ...message([]), parsed_output: { subtasks: [{ title: 'Only one', description: '' }] } }) }),
    );
    await expect(tooFew.breakDown({ card: board().cards['card-1'], board: board() })).rejects.toThrow('unexpected format');
  });
});

describe('live streaming summary', () => {
  it('forwards text deltas and returns the final text', async () => {
    const final = message([text('Done: 1 card.')]);
    const stream = vi.fn().mockReturnValue(fakeStream(['Done: ', '1 card.'], final));
    const provider = createLiveProvider(fakeClient({ stream }));
    const chunks: string[] = [];

    const summary = await provider.streamSummary({ board: board(), onText: (delta) => chunks.push(delta) });

    expect(chunks.join('')).toBe('Done: 1 card.');
    expect(summary).toBe('Done: 1 card.');
    expect(stream.mock.calls[0][0]).not.toHaveProperty('thinking');
  });
});

describe('error mapping', () => {
  const headers = { get: () => null } as unknown as Headers;

  it('shows friendly messages for typed SDK errors', () => {
    expect(describeAIError(new Anthropic.AuthenticationError(401, undefined, 'bad', headers))).toMatch(/key was rejected/);
    expect(describeAIError(new Anthropic.RateLimitError(429, undefined, 'slow down', headers))).toMatch(/Rate limit/);
    expect(describeAIError(new Anthropic.APIConnectionError({ message: 'offline' }))).toMatch(/Could not reach/);
    expect(describeAIError(new Anthropic.InternalServerError(500, undefined, 'boom', headers))).toMatch(/\(500\)/);
    expect(describeAIError(new Error('weird'))).toMatch(/Something went wrong/);
  });

  it('surfaces an authentication failure from the client as a readable message', async () => {
    const create = vi.fn().mockRejectedValue(new Anthropic.AuthenticationError(401, undefined, 'bad', headers));
    const provider = createLiveProvider(fakeClient({ create }));

    await expect(provider.runCommand({ message: 'x', board: board() })).rejects.toBeInstanceOf(Anthropic.AuthenticationError);
  });
});
