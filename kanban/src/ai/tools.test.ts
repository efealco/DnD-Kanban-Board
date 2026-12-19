import { describe, expect, it } from 'vitest';
import { createSeedBoard } from '../board/seed';
import { createToolSession, runTool, TOOL_DEFINITIONS } from './tools';

const parse = (content: string) => JSON.parse(content) as Record<string, unknown>;
const board = () => createSeedBoard(new Date('2026-12-19T12:00:00Z'));

describe('tool definitions', () => {
  it('exposes the five board tools in strict mode with object schemas', () => {
    expect(TOOL_DEFINITIONS.map((tool) => tool.name).sort()).toEqual(
      ['create_card', 'delete_card', 'list_cards', 'move_card', 'update_card'],
    );
    for (const tool of TOOL_DEFINITIONS) {
      expect(tool.strict).toBe(true);
      expect(tool.input_schema.type).toBe('object');
      expect(tool.input_schema).not.toHaveProperty('$schema');
    }
  });
});

describe('runTool', () => {
  it('lists cards read-only and filters by column and search', () => {
    const session = createToolSession(board());
    const result = runTool(session, 'list_cards', { column_id: 'todo', search: 'guide' });

    expect(result.isError).toBe(false);
    expect(parse(result.content)).toMatchObject({ count: 1, cards: [{ id: 'card-2', column: 'To Do' }] });
    expect(session.proposals).toHaveLength(0);
  });

  it('turns a create into a proposal without touching the board', () => {
    const original = board();
    const session = createToolSession(original);
    const result = runTool(session, 'create_card', { title: 'Review release notes', column_id: 'todo', priority: 'high' });

    expect(result.isError).toBe(false);
    const payload = parse(result.content);
    expect(payload.status).toBe('proposed');
    expect(String(payload.card_id)).toMatch(/^card-/);
    expect(session.proposals).toHaveLength(1);
    expect(session.proposals[0].summary).toBe('Create "Review release notes" in To Do');
    expect(session.working.cards[String(payload.card_id)]?.title).toBe('Review release notes');
    expect(original.cards[String(payload.card_id)]).toBeUndefined();
  });

  it('lets later proposals reference cards proposed earlier in the same turn', () => {
    const session = createToolSession(board());
    const created = parse(runTool(session, 'create_card', { title: 'Draft FAQ', column_id: 'todo' }).content);
    const moved = runTool(session, 'move_card', { card_id: created.card_id, column_id: 'done' });

    expect(moved.isError).toBe(false);
    expect(session.proposals.map((proposal) => proposal.action.type)).toEqual(['create_card', 'move_card']);
  });

  it('rejects malformed input with a message the model can act on', () => {
    const session = createToolSession(board());

    const badDate = runTool(session, 'update_card', { card_id: 'card-1', due_date: '2026-02-31' });
    expect(badDate.isError).toBe(true);
    expect(badDate.content).toContain('due_date');

    const extra = runTool(session, 'delete_card', { card_id: 'card-1', force: true });
    expect(extra.isError).toBe(true);

    const empty = runTool(session, 'update_card', { card_id: 'card-1' });
    expect(empty.isError).toBe(true);
    expect(session.proposals).toHaveLength(0);
  });

  it('rejects unknown tools and unknown cards or columns', () => {
    const session = createToolSession(board());

    expect(runTool(session, 'drop_database', {}).isError).toBe(true);
    expect(runTool(session, 'move_card', { card_id: 'nope', column_id: 'done' }).isError).toBe(true);
    expect(runTool(session, 'create_card', { title: 'A', column_id: 'nowhere' }).isError).toBe(true);
    expect(session.proposals).toHaveLength(0);
  });
});
