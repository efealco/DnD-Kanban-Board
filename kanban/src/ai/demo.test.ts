import { describe, expect, it } from 'vitest';
import { createSeedBoard } from '../board/seed';
import { createDemoProvider } from './demo';
import { isAbortError } from './errors';

const now = () => new Date('2026-12-19T12:00:00Z');
const board = () => createSeedBoard(new Date('2026-12-19T12:00:00Z'));
const demo = () => createDemoProvider({ delayMs: 0, now });

describe('demo command interpreter', () => {
  it('proposes moves for a topic and a new card for a compound command', async () => {
    const result = await demo().runCommand({
      message: 'move all docs tasks to Done and add a card to review the release notes',
      board: board(),
    });

    const summaries = result.proposals.map((proposal) => proposal.summary);
    expect(summaries).toContain('Move "Write onboarding guide for new contributors" to Done');
    expect(summaries).toContain('Create "Review the release notes" in To Do');
    expect(result.reply).toMatch(/Proposed 2 changes/);
  });

  it('is deterministic for the same input', async () => {
    const first = await demo().runCommand({ message: 'set all bug cards to high priority', board: board() });
    const second = await demo().runCommand({ message: 'set all bug cards to high priority', board: board() });
    expect(first.proposals.map((proposal) => proposal.action)).toEqual(second.proposals.map((proposal) => proposal.action));
    expect(first.proposals.length).toBeGreaterThan(0);
  });

  it('refuses to delete everything when no subject is named', async () => {
    const result = await demo().runCommand({ message: 'delete all cards', board: board() });
    expect(result.proposals).toHaveLength(0);
    expect(result.reply).toMatch(/Name the cards to delete/);
  });

  it('explains what it understands for unknown requests', async () => {
    const result = await demo().runCommand({ message: 'write me a poem', board: board() });
    expect(result.proposals).toHaveLength(0);
    expect(result.reply).toMatch(/Demo mode understands/);
  });

  it('reports missing columns instead of guessing', async () => {
    const result = await demo().runCommand({ message: 'move docs to Archive', board: board() });
    expect(result.proposals).toHaveLength(0);
    expect(result.reply).toMatch(/no column called "Archive"/);
  });

  it('can be cancelled mid-delay', async () => {
    const slow = createDemoProvider({ delayMs: 5000, now });
    const controller = new AbortController();
    const pending = slow.runCommand({ message: 'list', board: board(), signal: controller.signal });
    controller.abort();
    const error = await pending.catch((caught: unknown) => caught);
    expect(isAbortError(error)).toBe(true);
  });
});

describe('demo breakdown', () => {
  it('returns 3 to 7 subtasks from fixtures keyed by the card text', async () => {
    const subtasks = await demo().breakDown({ card: board().cards['card-1'], board: board() });
    expect(subtasks.length).toBeGreaterThanOrEqual(3);
    expect(subtasks.length).toBeLessThanOrEqual(7);
    expect(subtasks[0].title).toMatch(/CI runner/);
  });

  it('falls back to generic subtasks for unrelated cards', async () => {
    const subtasks = await demo().breakDown({ card: board().cards['card-3'], board: board() });
    expect(subtasks.length).toBeGreaterThanOrEqual(3);
    expect(subtasks[0].title).toMatch(/Clarify scope/);
  });
});

describe('demo summary', () => {
  it('streams text that matches the returned summary and uses real board data', async () => {
    const chunks: string[] = [];
    const summary = await demo().streamSummary({ board: board(), onText: (delta) => chunks.push(delta) });

    expect(chunks.join('')).toBe(summary);
    expect(summary).toContain('Done: 1 of 7 cards are complete');
    expect(summary).toContain('"Fix focus ring on mobile card actions"');
    expect(summary).toMatch(/1 overdue/);
  });
});
