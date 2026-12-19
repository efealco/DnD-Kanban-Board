import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createSeedBoard } from './seed';
import {
  applyBoardAction,
  createCardInSnapshot,
  deleteCardInSnapshot,
  moveCardInSnapshot,
  updateCardInSnapshot,
  type BoardAction,
} from './ops';
import { sanitizeSnapshot } from './sanitize';
import type { BoardSnapshot, CardDraft, CardId, CardPatch, ColumnId } from './types';

export const BOARD_STORAGE_KEY = 'kanban-board';
/** v1: columns + cards with a title only. v2: rich card model (priority, labels, due date, checklist). */
const STORAGE_VERSION = 2;

export interface AddCardOptions extends Partial<Omit<CardDraft, 'title'>> {
  /** Column to add to; defaults to the first column. */
  columnId?: ColumnId;
  /** Explicit id, used by the AI tools so proposals can reference cards before they exist. */
  id?: CardId;
}

export interface ApplyResult {
  action: BoardAction;
  ok: boolean;
  error?: string;
}

export interface BoardActions {
  /** Adds a card. Returns the new card id, or null for blank titles. */
  addCard: (title: string, options?: AddCardOptions) => CardId | null;
  /** Removes a card from the board. Unknown ids are ignored. */
  removeCard: (cardId: CardId) => void;
  /** Updates fields of an existing card. Unknown ids are ignored. */
  updateCard: (cardId: CardId, patch: CardPatch) => void;
  /**
   * Moves a card into `toColumnId` at `toIndex`, where the index refers to the
   * target list after the card has been taken out of its current position.
   */
  moveCard: (cardId: CardId, toColumnId: ColumnId, toIndex: number) => void;
  /**
   * Applies reviewed AI or user actions in order. Each action is checked against
   * the state left by the previous one; failed actions are reported, not thrown.
   */
  applyActions: (actions: BoardAction[]) => ApplyResult[];
}

export type BoardStore = BoardSnapshot & BoardActions;

export function createCardId(): CardId {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `card-${crypto.randomUUID()}`;
  }
  return `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function pickSnapshot(state: BoardSnapshot): BoardSnapshot {
  return { columns: state.columns, cards: state.cards };
}

/**
 * Creates an independent board store. The app uses the singleton `useBoardStore`;
 * tests create their own instances.
 */
export function createBoardStore(
  initial: BoardSnapshot = createSeedBoard(),
): UseBoundStore<StoreApi<BoardStore>> {
  return create<BoardStore>()(
    persist(
      (set, get) => {
        /** Runs a pure op against the current snapshot and commits it on success. */
        const commit = (run: (snapshot: BoardSnapshot) => { ok: true; snapshot: BoardSnapshot } | { ok: false; error: string }) => {
          const result = run(pickSnapshot(get()));
          if (result.ok) set(result.snapshot);
          return result;
        };

        return {
          ...initial,

          addCard: (rawTitle, options = {}) => {
            const { columnId, id, ...draft } = options;
            const cardId = id ?? createCardId();
            const result = commit((snapshot) =>
              createCardInSnapshot(snapshot, cardId, columnId, { ...draft, title: rawTitle.trim() }),
            );
            return result.ok ? cardId : null;
          },

          removeCard: (cardId) => {
            commit((snapshot) => deleteCardInSnapshot(snapshot, cardId));
          },

          updateCard: (cardId, patch) => {
            commit((snapshot) => updateCardInSnapshot(snapshot, cardId, patch));
          },

          moveCard: (cardId, toColumnId, toIndex) => {
            commit((snapshot) => moveCardInSnapshot(snapshot, cardId, toColumnId, toIndex));
          },

          applyActions: (actions) => {
            const results: ApplyResult[] = [];
            for (const action of actions) {
              const result = commit((snapshot) => applyBoardAction(snapshot, action));
              results.push(result.ok ? { action, ok: true } : { action, ok: false, error: result.error });
            }
            return results;
          },
        };
      },
      {
        name: BOARD_STORAGE_KEY,
        version: STORAGE_VERSION,
        storage: createJSONStorage(() => localStorage),
        partialize: (state): BoardSnapshot => pickSnapshot(state),
        migrate: (persisted) => sanitizeSnapshot(persisted) ?? createSeedBoard(),
      },
    ),
  );
}

export const useBoardStore = createBoardStore();
