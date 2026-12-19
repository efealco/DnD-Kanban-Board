/**
 * Tool definitions the model sees, and the validation + proposal pipeline that
 * every tool call goes through. Both demo and live providers use `runTool`, so
 * the demo exercises the same zod checks as the real API.
 *
 * Mutating tools never touch the board. They append a proposal to the session
 * and return a result that says the user has not approved it yet. The UI applies
 * proposals only after an explicit click.
 */
import { z } from 'zod';
import type Anthropic from '@anthropic-ai/sdk';
import { PRIORITIES, type BoardSnapshot, type Card, type CardId, type CardPatch } from '../board/types';
import { applyBoardAction, describeBoardAction, type BoardAction } from '../board/ops';
import { createCardId } from '../board/store';
import { isCalendarDate } from '../board/dates';

const title = z.string().trim().min(1, 'Title cannot be empty').max(200);
const cardId = z.string().min(1, 'card_id is required');
const columnId = z.string().min(1, 'column_id is required');
const label = z.string().trim().min(1).max(30);
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD format')
  .refine(isCalendarDate, 'Not a real calendar date');

export const TOOL_SCHEMAS = {
  list_cards: z
    .object({
      column_id: columnId.optional(),
      search: z.string().max(200).optional(),
    })
    .strict(),
  create_card: z
    .object({
      title,
      column_id: columnId,
      description: z.string().max(1000).optional(),
      priority: z.enum(PRIORITIES).optional(),
      labels: z.array(label).max(5).optional(),
      due_date: isoDate.optional(),
    })
    .strict(),
  move_card: z
    .object({
      card_id: cardId,
      column_id: columnId,
      position: z.number().int().min(0).optional(),
    })
    .strict(),
  update_card: z
    .object({
      card_id: cardId,
      title: title.optional(),
      description: z.string().max(1000).optional(),
      priority: z.enum(PRIORITIES).optional(),
      labels: z.array(label).max(5).optional(),
      due_date: isoDate.nullable().optional(),
    })
    .strict()
    .refine((input) => Object.keys(input).some((key) => key !== 'card_id'), {
      message: 'Provide at least one field to change.',
    }),
  delete_card: z.object({ card_id: cardId }).strict(),
} as const;

export type ToolName = keyof typeof TOOL_SCHEMAS;

export type ToolInput<T extends ToolName> = z.infer<(typeof TOOL_SCHEMAS)[T]>;

const DESCRIPTIONS: Record<ToolName, string> = {
  list_cards:
    'Read cards on the board, optionally limited to one column or matched by text in the title, labels or description. Read-only.',
  create_card:
    'Propose adding a new card. The user must approve it before it is applied.',
  move_card:
    'Propose moving a card to another column. Omit position to place it at the end of the column.',
  update_card:
    'Propose changing a card. Only the fields you pass change. Pass due_date as null to clear it.',
  delete_card: 'Propose deleting a card. The user must approve it before it is applied.',
};

function toInputSchema(schema: z.ZodType): Anthropic.Tool.InputSchema {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>;
  return json as Anthropic.Tool.InputSchema;
}

/** Tool definitions passed to `messages.create`. Strict mode asks the API to match these schemas. */
export const TOOL_DEFINITIONS: Anthropic.Tool[] = (Object.keys(TOOL_SCHEMAS) as ToolName[]).map(
  (name) => ({
    name,
    description: DESCRIPTIONS[name],
    strict: true,
    input_schema: toInputSchema(TOOL_SCHEMAS[name]),
  }),
);

export interface ProposedAction {
  id: string;
  action: BoardAction;
  /** Human-readable, resolved against the board as it was when the proposal was made. */
  summary: string;
}

export interface ToolSession {
  /** The board as it would look once every proposal so far is applied. */
  working: BoardSnapshot;
  proposals: ProposedAction[];
}

export interface ToolResult {
  content: string;
  isError: boolean;
}

export function createToolSession(board: BoardSnapshot): ToolSession {
  return { working: board, proposals: [] };
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length ? issue.path.join('.') : 'input'}: ${issue.message}`)
    .join('; ');
}

function fail(message: string): ToolResult {
  return { content: JSON.stringify({ error: message }), isError: true };
}

function succeed(payload: Record<string, unknown>): ToolResult {
  return { content: JSON.stringify(payload), isError: false };
}

function propose(session: ToolSession, action: BoardAction, extra: Record<string, unknown> = {}): ToolResult {
  const summary = describeBoardAction(action, session.working);
  const next = applyBoardAction(session.working, action);
  if (!next.ok) return fail(next.error);

  session.working = next.snapshot;
  session.proposals.push({ id: `proposal-${session.proposals.length + 1}`, action, summary });
  return succeed({
    status: 'proposed',
    summary,
    note: 'Not applied yet. The user has to approve it.',
    ...extra,
  });
}

function describeCard(card: Card, columnTitle: string) {
  return {
    id: card.id,
    title: card.title,
    column: columnTitle,
    priority: card.priority,
    labels: card.labels,
    due_date: card.dueDate,
    description: card.description.slice(0, 200),
    checklist: card.checklist.length
      ? `${card.checklist.filter((item) => item.done).length}/${card.checklist.length} done`
      : null,
  };
}

function listCards(session: ToolSession, input: ToolInput<'list_cards'>): ToolResult {
  const { working } = session;
  const columns = working.columns.filter((column) => !input.column_id || column.id === input.column_id);
  if (input.column_id && columns.length === 0) return fail(`Column "${input.column_id}" does not exist.`);

  const needle = input.search?.trim().toLowerCase();
  const cards = columns.flatMap((column) =>
    column.cardIds
      .map((id) => working.cards[id])
      .filter((card): card is Card => Boolean(card))
      .filter(
        (card) =>
          !needle ||
          [card.title, card.description, ...card.labels].join(' ').toLowerCase().includes(needle),
      )
      .map((card) => describeCard(card, column.title)),
  );
  return succeed({ count: cards.length, cards });
}

/** Runs one tool call from the model against the session. Never throws. */
export function runTool(session: ToolSession, name: string, rawInput: unknown): ToolResult {
  if (!(name in TOOL_SCHEMAS)) return fail(`Unknown tool "${name}".`);
  const schema = TOOL_SCHEMAS[name as ToolName];
  const parsed = schema.safeParse(rawInput);
  if (!parsed.success) return fail(formatIssues(parsed.error));

  switch (name as ToolName) {
    case 'list_cards':
      return listCards(session, parsed.data as ToolInput<'list_cards'>);

    case 'create_card': {
      const input = parsed.data as ToolInput<'create_card'>;
      const id: CardId = createCardId();
      return propose(
        session,
        {
          type: 'create_card',
          cardId: id,
          columnId: input.column_id,
          card: {
            title: input.title,
            description: input.description,
            priority: input.priority,
            labels: input.labels,
            dueDate: input.due_date ?? null,
          },
        },
        { card_id: id },
      );
    }

    case 'move_card': {
      const input = parsed.data as ToolInput<'move_card'>;
      return propose(session, {
        type: 'move_card',
        cardId: input.card_id,
        columnId: input.column_id,
        position: input.position ?? Number.MAX_SAFE_INTEGER,
      });
    }

    case 'update_card': {
      const input = parsed.data as ToolInput<'update_card'>;
      const patch: CardPatch = {};
      if (input.title !== undefined) patch.title = input.title;
      if (input.description !== undefined) patch.description = input.description;
      if (input.priority !== undefined) patch.priority = input.priority;
      if (input.labels !== undefined) patch.labels = input.labels;
      if (input.due_date !== undefined) patch.dueDate = input.due_date;
      return propose(session, { type: 'update_card', cardId: input.card_id, patch });
    }

    case 'delete_card': {
      const input = parsed.data as ToolInput<'delete_card'>;
      return propose(session, { type: 'delete_card', cardId: input.card_id });
    }
  }
}
