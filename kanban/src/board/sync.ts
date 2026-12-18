/**
 * Cross-tab synchronisation for the board store.
 *
 * Every tab publishes its snapshot whenever the board changes and applies the
 * snapshots it receives from other tabs. Messages travel over BroadcastChannel
 * when the browser supports it; otherwise they are written to a dedicated
 * localStorage key and picked up through the `storage` event, which browsers
 * fire in every other tab (never in the tab that wrote it).
 */
import type { StoreApi } from 'zustand';
import type { BoardSnapshot } from './types';
import type { BoardStore } from './store';

export const BOARD_SYNC_CHANNEL = 'kanban-board-sync';
export const BOARD_SYNC_STORAGE_KEY = 'kanban-board:sync';

export interface SyncMessage {
  sourceId: string;
  snapshot: BoardSnapshot;
}

/** A minimal message bus. Implementations must not deliver a message back to its sender. */
export interface SyncTransport {
  post: (message: SyncMessage) => void;
  subscribe: (handler: (message: SyncMessage) => void) => () => void;
  close: () => void;
}

export function createBroadcastTransport(
  channelName: string = BOARD_SYNC_CHANNEL,
): SyncTransport {
  const channel = new BroadcastChannel(channelName);
  return {
    post: (message) => channel.postMessage(message),
    subscribe: (handler) => {
      const listener = (event: MessageEvent<SyncMessage>) => handler(event.data);
      channel.addEventListener('message', listener);
      return () => channel.removeEventListener('message', listener);
    },
    close: () => channel.close(),
  };
}

interface StoragePayload extends SyncMessage {
  /** Changes on every write so that identical snapshots still fire `storage`. */
  nonce: number;
}

export function createStorageTransport(
  storage: Storage = localStorage,
  key: string = BOARD_SYNC_STORAGE_KEY,
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): SyncTransport {
  return {
    post: (message) => {
      const payload: StoragePayload = { ...message, nonce: Math.random() };
      storage.setItem(key, JSON.stringify(payload));
    },
    subscribe: (handler) => {
      const listener = (event: Event) => {
        const storageEvent = event as StorageEvent;
        if (storageEvent.key !== key || !storageEvent.newValue) return;
        try {
          const { sourceId, snapshot } = JSON.parse(storageEvent.newValue) as StoragePayload;
          handler({ sourceId, snapshot });
        } catch {
          // Ignore malformed payloads written by other code.
        }
      };
      target.addEventListener('storage', listener);
      return () => target.removeEventListener('storage', listener);
    },
    close: () => {},
  };
}

/** Prefers BroadcastChannel and falls back to storage events. */
export function createDefaultTransport(): SyncTransport {
  if (typeof BroadcastChannel !== 'undefined') {
    return createBroadcastTransport();
  }
  return createStorageTransport();
}

export function isBoardSnapshot(value: unknown): value is BoardSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<BoardSnapshot>;
  return (
    Array.isArray(candidate.columns) &&
    candidate.columns.every(
      (column) =>
        column &&
        typeof column.id === 'string' &&
        typeof column.title === 'string' &&
        Array.isArray(column.cardIds) &&
        column.cardIds.every((id) => typeof id === 'string'),
    ) &&
    !!candidate.cards &&
    typeof candidate.cards === 'object'
  );
}

function pickSnapshot(state: BoardStore): BoardSnapshot {
  return { columns: state.columns, cards: state.cards };
}

/**
 * Connects a store to other tabs. Returns a function that disconnects it.
 * `sourceId` identifies this tab so it never applies its own messages.
 */
export function connectBoardSync(
  store: StoreApi<BoardStore>,
  transport: SyncTransport = createDefaultTransport(),
  sourceId: string = createSourceId(),
): () => void {
  let applyingRemote = false;

  const unsubscribeStore = store.subscribe((state, previous) => {
    if (applyingRemote) return;
    if (state.columns === previous.columns && state.cards === previous.cards) return;
    transport.post({ sourceId, snapshot: pickSnapshot(state) });
  });

  const unsubscribeTransport = transport.subscribe((message) => {
    if (message.sourceId === sourceId || !isBoardSnapshot(message.snapshot)) return;
    applyingRemote = true;
    try {
      store.setState(message.snapshot);
    } finally {
      applyingRemote = false;
    }
  });

  return () => {
    unsubscribeStore();
    unsubscribeTransport();
    transport.close();
  };
}

function createSourceId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
