export type CardId = string;
export type ColumnId = string;

export interface Card {
  id: CardId;
  title: string;
}

export interface Column {
  id: ColumnId;
  title: string;
  /** Ordered list of card ids; the array order is the visual order. */
  cardIds: CardId[];
}

/** The part of the store that is persisted and synchronised across tabs. */
export interface BoardSnapshot {
  columns: Column[];
  cards: Record<CardId, Card>;
}
