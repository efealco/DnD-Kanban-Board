import { describe, expect, it } from 'vitest';
import { applyBoardAction, deleteCardInSnapshot, describeBoardAction, moveCardInSnapshot } from './ops';
import { createSeedBoard } from './seed';
import { sanitizeSnapshot } from './sanitize';
import type { BoardSnapshot } from './types';

const board = (): BoardSnapshot => createSeedBoard(new Date('2026-12-19T12:00:00Z'));

describe('pure board operations', () => {
  it('creates a card with defaults in the requested column', () => {
    const result = applyBoardAction(board(), {
      type: 'create_card',
      cardId: 'card-new',
      columnId: 'done',
      card: { title: '  Ship it  ' },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.cards['card-new']).toMatchObject({
      title: 'Ship it',
      priority: 'medium',
      labels: [],
      dueDate: null,
      checklist: [],
      parentId: null,
    });
    expect(result.snapshot.columns.find((column) => column.id === 'done')?.cardIds).toContain('card-new');
  });

  it('refuses unknown columns, blank titles and duplicate ids', () => {
    expect(applyBoardAction(board(), { type: 'create_card', cardId: 'x', columnId: 'nope', card: { title: 'A' } })).toMatchObject({ ok: false });
    expect(applyBoardAction(board(), { type: 'create_card', cardId: 'x', columnId: 'todo', card: { title: '   ' } })).toMatchObject({ ok: false });
    expect(applyBoardAction(board(), { type: 'create_card', cardId: 'card-1', columnId: 'todo', card: { title: 'Dup' } })).toMatchObject({ ok: false });
  });

  it('moves a card and clamps the position', () => {
    const result = moveCardInSnapshot(board(), 'card-1', 'done', 999);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.columns.find((column) => column.id === 'done')?.cardIds).toEqual(['card-7', 'card-1']);
    expect(result.snapshot.columns.find((column) => column.id === 'todo')?.cardIds).toEqual(['card-2', 'card-3']);
  });

  it('updates only the fields in the patch', () => {
    const result = applyBoardAction(board(), {
      type: 'update_card',
      cardId: 'card-2',
      patch: { priority: 'high', dueDate: '2027-01-02' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.cards['card-2']).toMatchObject({
      title: 'Write onboarding guide for new contributors',
      priority: 'high',
      dueDate: '2027-01-02',
    });
  });

  it('rejects an empty title on update and unknown cards on delete', () => {
    expect(applyBoardAction(board(), { type: 'update_card', cardId: 'card-2', patch: { title: '  ' } })).toMatchObject({ ok: false });
    expect(deleteCardInSnapshot(board(), 'missing')).toMatchObject({ ok: false });
  });

  it('deletes a card from its column', () => {
    const result = applyBoardAction(board(), { type: 'delete_card', cardId: 'card-7' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.cards['card-7']).toBeUndefined();
    expect(result.snapshot.columns.find((column) => column.id === 'done')?.cardIds).toEqual([]);
  });

  it('describes actions with the current titles and column names', () => {
    const snapshot = board();
    expect(describeBoardAction({ type: 'move_card', cardId: 'card-2', columnId: 'done', position: 0 }, snapshot)).toBe(
      'Move "Write onboarding guide for new contributors" to Done',
    );
    expect(describeBoardAction({ type: 'delete_card', cardId: 'card-3' }, snapshot)).toBe(
      'Delete "Design empty state for the archive view"',
    );
  });
});

describe('sanitizeSnapshot', () => {
  it('fills in fields from version 1 cards and drops invalid references', () => {
    const cleaned = sanitizeSnapshot({
      columns: [
        { id: 'todo', title: 'To Do', cardIds: ['a', 'ghost', 'a'] },
        { id: 'done', title: 'Done', cardIds: ['b'] },
      ],
      cards: {
        a: { id: 'a', title: 'Old card' },
        b: { id: 'b', title: 'Due card', dueDate: '2026-13-40', priority: 'urgent', labels: ['x', 2] },
      },
    });

    expect(cleaned).not.toBeNull();
    expect(cleaned!.columns[0].cardIds).toEqual(['a']);
    expect(cleaned!.cards.a).toMatchObject({ description: '', priority: 'medium', labels: [], dueDate: null, checklist: [] });
    expect(cleaned!.cards.b).toMatchObject({ priority: 'medium', labels: ['x'], dueDate: null });
  });

  it('returns null for values that are not a board', () => {
    expect(sanitizeSnapshot('nope')).toBeNull();
    expect(sanitizeSnapshot({ columns: [{ id: 1 }], cards: {} })).toBeNull();
  });
});
