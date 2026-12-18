import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createSeedBoard } from './seed';
import type { BoardSnapshot, CardId, ColumnId } from './types';

export const BOARD_STORAGE_KEY = 'kanban-board';
const STORAGE_VERSION = 1;

export interface BoardActions {
  /** Appends a card to the first column. Returns the new card id, or null for blank titles. */
  addCard: (title: string) => CardId | null;
  /** Removes a card from the board. Unknown ids are ignored. */
  removeCard: (cardId: CardId) => void;
  /**
   * Moves a card into `toColumnId` at `toIndex`, where the index refers to the
   * target list after the card has been taken out of its current position.
   */
  moveCard: (cardId: CardId, toColumnId: ColumnId, toIndex: number) => void;
}

export type BoardStore = BoardSnapshot & BoardActions;

export function createCardId(): CardId {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `card-${crypto.randomUUID()}`;
  }
  return `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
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
      (set, get) => ({
        ...initial,

        addCard: (rawTitle) => {
          const title = rawTitle.trim();
          const { columns } = get();
          const [firstColumn] = columns;
          if (!title || !firstColumn) return null;

          const id = createCardId();
          set((state) => ({
            cards: { ...state.cards, [id]: { id, title } },
            columns: state.columns.map((column) =>
              column.id === firstColumn.id
                ? { ...column, cardIds: [...column.cardIds, id] }
                : column,
            ),
          }));
          return id;
        },

        removeCard: (cardId) => {
          if (!get().cards[cardId]) return;
          set((state) => {
            const { [cardId]: _removed, ...cards } = state.cards;
            return {
              cards,
              columns: state.columns.map((column) =>
                column.cardIds.includes(cardId)
                  ? { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) }
                  : column,
              ),
            };
          });
        },

        moveCard: (cardId, toColumnId, toIndex) => {
          const { columns } = get();
          const target = columns.find((column) => column.id === toColumnId);
          if (!target || !columns.some((column) => column.cardIds.includes(cardId))) {
            return;
          }

          set((state) => ({
            columns: state.columns.map((column) => {
              const withoutCard = column.cardIds.filter((id) => id !== cardId);
              if (column.id !== toColumnId) {
                return withoutCard.length === column.cardIds.length
                  ? column
                  : { ...column, cardIds: withoutCard };
              }
              const index = Math.min(Math.max(toIndex, 0), withoutCard.length);
              return {
                ...column,
                cardIds: [
                  ...withoutCard.slice(0, index),
                  cardId,
                  ...withoutCard.slice(index),
                ],
              };
            }),
          }));
        },
      }),
      {
        name: BOARD_STORAGE_KEY,
        version: STORAGE_VERSION,
        storage: createJSONStorage(() => localStorage),
        partialize: (state): BoardSnapshot => ({
          columns: state.columns,
          cards: state.cards,
        }),
      },
    ),
  );
}

export const useBoardStore = createBoardStore();
