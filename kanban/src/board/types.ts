export type CardId = string;
export type ColumnId = string;

export const PRIORITIES = ['low', 'medium', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Card {
  id: CardId;
  title: string;
  description: string;
  priority: Priority;
  /** Short free-text tags, e.g. "docs" or "bug". */
  labels: string[];
  /** ISO calendar date (YYYY-MM-DD) or null when the card has no deadline. */
  dueDate: string | null;
  checklist: ChecklistItem[];
  /** Set when the card was created as a subtask of another card. */
  parentId: CardId | null;
}

/** Fields a caller may set when creating a card. Everything except `title` is optional. */
export type CardDraft = Pick<Card, 'title'> &
  Partial<Pick<Card, 'description' | 'priority' | 'labels' | 'dueDate' | 'checklist' | 'parentId'>>;

/** Fields that can be changed on an existing card. */
export type CardPatch = Partial<
  Pick<Card, 'title' | 'description' | 'priority' | 'labels' | 'dueDate' | 'checklist'>
>;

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
