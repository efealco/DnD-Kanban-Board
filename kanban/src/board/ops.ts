/**
 * Pure board operations. The store, the AI tool layer and the preview all use
 * these, so a proposed change is checked against exactly the logic that will
 * apply it later.
 */
import type { BoardSnapshot, CardDraft, CardId, CardPatch, ColumnId, Card } from './types';

export type OpResult = { ok: true; snapshot: BoardSnapshot } | { ok: false; error: string };

/** A single, serialisable change to the board. */
export type BoardAction =
  | { type: 'create_card'; cardId: CardId; columnId: ColumnId; card: CardDraft }
  | { type: 'move_card'; cardId: CardId; columnId: ColumnId; position: number }
  | { type: 'update_card'; cardId: CardId; patch: CardPatch }
  | { type: 'delete_card'; cardId: CardId };

export function createCardInSnapshot(
  snapshot: BoardSnapshot,
  cardId: CardId,
  columnId: ColumnId | undefined,
  draft: CardDraft,
): OpResult {
  const title = draft.title.trim();
  const column = columnId
    ? snapshot.columns.find((candidate) => candidate.id === columnId)
    : snapshot.columns[0];
  if (!title) return { ok: false, error: 'Card title cannot be empty.' };
  if (!column) return { ok: false, error: `Column "${columnId}" does not exist.` };
  if (snapshot.cards[cardId]) return { ok: false, error: `Card id "${cardId}" is already in use.` };

  const card: Card = {
    id: cardId,
    title,
    description: draft.description ?? '',
    priority: draft.priority ?? 'medium',
    labels: draft.labels ?? [],
    dueDate: draft.dueDate ?? null,
    checklist: draft.checklist ?? [],
    parentId: draft.parentId ?? null,
  };
  return {
    ok: true,
    snapshot: {
      cards: { ...snapshot.cards, [cardId]: card },
      columns: snapshot.columns.map((candidate) =>
        candidate.id === column.id
          ? { ...candidate, cardIds: [...candidate.cardIds, cardId] }
          : candidate,
      ),
    },
  };
}

export function moveCardInSnapshot(
  snapshot: BoardSnapshot,
  cardId: CardId,
  toColumnId: ColumnId,
  toIndex: number,
): OpResult {
  const target = snapshot.columns.find((column) => column.id === toColumnId);
  if (!target) return { ok: false, error: `Column "${toColumnId}" does not exist.` };
  if (!snapshot.columns.some((column) => column.cardIds.includes(cardId))) {
    return { ok: false, error: `Card "${cardId}" does not exist.` };
  }

  const columns = snapshot.columns.map((column) => {
    const withoutCard = column.cardIds.filter((id) => id !== cardId);
    if (column.id !== toColumnId) {
      return withoutCard.length === column.cardIds.length
        ? column
        : { ...column, cardIds: withoutCard };
    }
    const index = Math.min(Math.max(toIndex, 0), withoutCard.length);
    return {
      ...column,
      cardIds: [...withoutCard.slice(0, index), cardId, ...withoutCard.slice(index)],
    };
  });
  return { ok: true, snapshot: { ...snapshot, columns } };
}

export function updateCardInSnapshot(
  snapshot: BoardSnapshot,
  cardId: CardId,
  patch: CardPatch,
): OpResult {
  const card = snapshot.cards[cardId];
  if (!card) return { ok: false, error: `Card "${cardId}" does not exist.` };
  const title = patch.title === undefined ? card.title : patch.title.trim();
  if (!title) return { ok: false, error: 'Card title cannot be empty.' };
  return {
    ok: true,
    snapshot: {
      ...snapshot,
      cards: { ...snapshot.cards, [cardId]: { ...card, ...patch, title } },
    },
  };
}

export function deleteCardInSnapshot(snapshot: BoardSnapshot, cardId: CardId): OpResult {
  if (!snapshot.cards[cardId]) return { ok: false, error: `Card "${cardId}" does not exist.` };
  const { [cardId]: _removed, ...cards } = snapshot.cards;
  return {
    ok: true,
    snapshot: {
      cards,
      columns: snapshot.columns.map((column) =>
        column.cardIds.includes(cardId)
          ? { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) }
          : column,
      ),
    },
  };
}

export function applyBoardAction(snapshot: BoardSnapshot, action: BoardAction): OpResult {
  switch (action.type) {
    case 'create_card':
      return createCardInSnapshot(snapshot, action.cardId, action.columnId, action.card);
    case 'move_card':
      return moveCardInSnapshot(snapshot, action.cardId, action.columnId, action.position);
    case 'update_card':
      return updateCardInSnapshot(snapshot, action.cardId, action.patch);
    case 'delete_card':
      return deleteCardInSnapshot(snapshot, action.cardId);
  }
}

/** Human-readable one-line description, resolved against the board the action applies to. */
export function describeBoardAction(action: BoardAction, snapshot: BoardSnapshot): string {
  const titleOf = (cardId: CardId) => snapshot.cards[cardId]?.title ?? cardId;
  const columnTitle = (columnId: ColumnId) =>
    snapshot.columns.find((column) => column.id === columnId)?.title ?? columnId;

  switch (action.type) {
    case 'create_card':
      return `Create "${action.card.title}" in ${columnTitle(action.columnId)}`;
    case 'move_card':
      return `Move "${titleOf(action.cardId)}" to ${columnTitle(action.columnId)}`;
    case 'update_card': {
      const fields = Object.keys(action.patch).join(', ');
      return `Update "${titleOf(action.cardId)}" (${fields})`;
    }
    case 'delete_card':
      return `Delete "${titleOf(action.cardId)}"`;
  }
}
