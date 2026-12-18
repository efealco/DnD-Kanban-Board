import { afterEach, describe, expect, it } from 'vitest';
import { createBoardStore } from './store';
import {
  BOARD_SYNC_STORAGE_KEY,
  connectBoardSync,
  createStorageTransport,
  isBoardSnapshot,
  type SyncMessage,
  type SyncTransport,
} from './sync';
import type { BoardSnapshot } from './types';

const emptyBoard = (): BoardSnapshot => ({
  columns: [
    { id: 'todo', title: 'To Do', cardIds: [] },
    { id: 'done', title: 'Done', cardIds: [] },
  ],
  cards: {},
});

/** In-memory stand-in for BroadcastChannel: delivers to every other peer. */
function createBus() {
  const peers = new Set<{ handler: (m: SyncMessage) => void }>();
  return {
    transportFor(): SyncTransport {
      const peer = { handler: (_: SyncMessage) => {} };
      peers.add(peer);
      return {
        post: (message) => {
          for (const other of peers) if (other !== peer) other.handler(structuredClone(message));
        },
        subscribe: (handler) => {
          peer.handler = handler;
          return () => peers.delete(peer);
        },
        close: () => peers.delete(peer),
      };
    },
  };
}

describe('connectBoardSync', () => {
  const disconnects: Array<() => void> = [];
  afterEach(() => disconnects.splice(0).forEach((disconnect) => disconnect()));

  it('propagates changes from one store to another', () => {
    const bus = createBus();
    const tabA = createBoardStore(emptyBoard());
    const tabB = createBoardStore(emptyBoard());
    disconnects.push(connectBoardSync(tabA, bus.transportFor(), 'a'));
    disconnects.push(connectBoardSync(tabB, bus.transportFor(), 'b'));

    const id = tabA.getState().addCard('From tab A')!;

    expect(tabB.getState().cards[id]?.title).toBe('From tab A');
    expect(tabB.getState().columns[0].cardIds).toEqual([id]);

    tabB.getState().moveCard(id, 'done', 0);
    expect(tabA.getState().columns[1].cardIds).toEqual([id]);
  });

  it('does not echo messages back to the sender', () => {
    const bus = createBus();
    const sent: SyncMessage[] = [];
    const base = bus.transportFor();
    const store = createBoardStore(emptyBoard());
    disconnects.push(
      connectBoardSync(store, { ...base, post: (m) => { sent.push(m); base.post(m); } }, 'solo'),
    );

    store.getState().addCard('Once');
    expect(sent).toHaveLength(1);
    expect(sent[0].sourceId).toBe('solo');
  });

  it('ignores messages with invalid snapshots', () => {
    let deliver: (m: SyncMessage) => void = () => {};
    const transport: SyncTransport = {
      post: () => {},
      subscribe: (handler) => {
        deliver = handler;
        return () => {};
      },
      close: () => {},
    };
    const store = createBoardStore(emptyBoard());
    disconnects.push(connectBoardSync(store, transport, 'me'));

    const before = store.getState().columns;
    deliver({ sourceId: 'other', snapshot: { columns: 'nope', cards: null } as unknown as BoardSnapshot });
    expect(store.getState().columns).toBe(before);
  });

  it('stops syncing after disconnect', () => {
    const bus = createBus();
    const tabA = createBoardStore(emptyBoard());
    const tabB = createBoardStore(emptyBoard());
    const disconnectA = connectBoardSync(tabA, bus.transportFor(), 'a');
    disconnects.push(connectBoardSync(tabB, bus.transportFor(), 'b'));

    disconnectA();
    tabA.getState().addCard('Not synced');
    expect(Object.keys(tabB.getState().cards)).toHaveLength(0);
  });
});

describe('storage fallback transport', () => {
  it('writes snapshots to localStorage and receives them via storage events', () => {
    const received: SyncMessage[] = [];
    const target = new EventTarget() as unknown as Window;
    const transport = createStorageTransport(localStorage, BOARD_SYNC_STORAGE_KEY, target);
    const unsubscribe = transport.subscribe((message) => received.push(message));

    const snapshot = emptyBoard();
    transport.post({ sourceId: 'tab-1', snapshot });
    expect(localStorage.getItem(BOARD_SYNC_STORAGE_KEY)).toContain('"sourceId":"tab-1"');

    // Simulate the browser delivering a storage event to another tab.
    target.dispatchEvent(
      new StorageEvent('storage', { key: BOARD_SYNC_STORAGE_KEY, newValue: localStorage.getItem(BOARD_SYNC_STORAGE_KEY) }),
    );
    expect(received).toEqual([{ sourceId: 'tab-1', snapshot }]);

    // Unrelated keys and malformed payloads are ignored.
    target.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: '{}' }));
    target.dispatchEvent(new StorageEvent('storage', { key: BOARD_SYNC_STORAGE_KEY, newValue: '{oops' }));
    expect(received).toHaveLength(1);

    unsubscribe();
  });
});

describe('isBoardSnapshot', () => {
  it('accepts well-formed boards and rejects others', () => {
    expect(isBoardSnapshot(emptyBoard())).toBe(true);
    expect(isBoardSnapshot({ columns: [{ id: 'x', title: 'X', cardIds: [1] }], cards: {} })).toBe(false);
    expect(isBoardSnapshot(null)).toBe(false);
    expect(isBoardSnapshot({ columns: [], cards: undefined })).toBe(false);
  });
});
