import { describe, expect, it, beforeEach } from 'vitest';
import { BOARD_STORAGE_KEY, createBoardStore } from './store';
import { createSeedBoard } from './seed';
import type { BoardSnapshot } from './types';

function emptyBoard(): BoardSnapshot {
  return {
    columns: [
      { id: 'todo', title: 'To Do', cardIds: [] },
      { id: 'done', title: 'Done', cardIds: [] },
    ],
    cards: {},
  };
}

describe('createSeedBoard', () => {
  it('provides a small, consistent demo board', () => {
    const board = createSeedBoard();
    const allIds = board.columns.flatMap((column) => column.cardIds);

    expect(board.columns.length).toBeGreaterThanOrEqual(3);
    expect(allIds.length).toBeGreaterThanOrEqual(5);
    expect(allIds.length).toBeLessThanOrEqual(8);
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(Object.keys(board.cards).sort()).toEqual([...allIds].sort());
    expect(allIds.every((id) => !/^[AB]\d+$/.test(board.cards[id].title))).toBe(true);
  });
});

describe('board store', () => {
  beforeEach(() => localStorage.clear());

  it('adds a trimmed card to the first column', () => {
    const store = createBoardStore(emptyBoard());
    const id = store.getState().addCard('  Write tests  ');

    expect(id).not.toBeNull();
    expect(store.getState().cards[id!].title).toBe('Write tests');
    expect(store.getState().columns[0].cardIds).toEqual([id]);
    expect(store.getState().columns[1].cardIds).toEqual([]);
  });

  it('ignores blank titles', () => {
    const store = createBoardStore(emptyBoard());

    expect(store.getState().addCard('   ')).toBeNull();
    expect(Object.keys(store.getState().cards)).toHaveLength(0);
  });

  it('removes a card from the board and from its column', () => {
    const store = createBoardStore(emptyBoard());
    const keep = store.getState().addCard('Keep')!;
    const drop = store.getState().addCard('Drop')!;

    store.getState().removeCard(drop);

    expect(store.getState().cards[drop]).toBeUndefined();
    expect(store.getState().columns[0].cardIds).toEqual([keep]);
  });

  it('moves a card between columns at a given index', () => {
    const store = createBoardStore(emptyBoard());
    const a = store.getState().addCard('A')!;
    const b = store.getState().addCard('B')!;
    const c = store.getState().addCard('C')!;

    store.getState().moveCard(a, 'done', 0);

    expect(store.getState().columns[0].cardIds).toEqual([b, c]);
    expect(store.getState().columns[1].cardIds).toEqual([a]);
  });

  it('reorders cards within a column', () => {
    const store = createBoardStore(emptyBoard());
    const a = store.getState().addCard('A')!;
    const b = store.getState().addCard('B')!;
    const c = store.getState().addCard('C')!;

    store.getState().moveCard(a, 'todo', 2);
    expect(store.getState().columns[0].cardIds).toEqual([b, c, a]);

    store.getState().moveCard(a, 'todo', 0);
    expect(store.getState().columns[0].cardIds).toEqual([a, b, c]);
  });

  it('clamps out-of-range indexes and ignores unknown cards or columns', () => {
    const store = createBoardStore(emptyBoard());
    const a = store.getState().addCard('A')!;

    store.getState().moveCard(a, 'done', 99);
    expect(store.getState().columns[1].cardIds).toEqual([a]);

    const before = store.getState().columns;
    store.getState().moveCard('missing', 'todo', 0);
    store.getState().moveCard(a, 'nowhere', 0);
    expect(store.getState().columns).toBe(before);
  });

  it('persists the board to localStorage and restores it on a fresh store', () => {
    const store = createBoardStore(emptyBoard());
    const id = store.getState().addCard('Survives reload')!;

    const stored = JSON.parse(localStorage.getItem(BOARD_STORAGE_KEY)!);
    expect(stored.state.cards[id].title).toBe('Survives reload');
    expect(stored.state.addCard).toBeUndefined();

    const reloaded = createBoardStore(emptyBoard());
    expect(reloaded.getState().cards[id]?.title).toBe('Survives reload');
    expect(reloaded.getState().columns[0].cardIds).toEqual([id]);
  });

  it('starts from the seed board when nothing is persisted', () => {
    const store = createBoardStore();
    expect(store.getState().columns.map((column) => column.title)).toEqual([
      'To Do',
      'In Progress',
      'In Review',
      'Done',
    ]);
  });
});
