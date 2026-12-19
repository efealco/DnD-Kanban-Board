/**
 * Validates and normalises untrusted board data: persisted state from older app
 * versions, and snapshots received from other tabs.
 */
import { isCalendarDate } from './dates';
import { PRIORITIES, type BoardSnapshot, type Card, type ChecklistItem, type Priority } from './types';


function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asPriority(value: unknown): Priority {
  return PRIORITIES.includes(value as Priority) ? (value as Priority) : 'medium';
}

function asChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .filter((item) => typeof item.id === 'string' && typeof item.text === 'string')
    .map((item) => ({ id: item.id as string, text: item.text as string, done: item.done === true }));
}

/** Fills in fields that version 1 cards did not have. Returns null for unusable input. */
export function normalizeCard(value: unknown): Card | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string') {
    return null;
  }
  return {
    id: value.id,
    title: value.title,
    description: typeof value.description === 'string' ? value.description : '',
    priority: asPriority(value.priority),
    labels: Array.isArray(value.labels)
      ? value.labels.filter((label): label is string => typeof label === 'string')
      : [],
    dueDate:
      typeof value.dueDate === 'string' && isCalendarDate(value.dueDate) ? value.dueDate : null,
    checklist: asChecklist(value.checklist),
    parentId: typeof value.parentId === 'string' ? value.parentId : null,
  };
}

/** Returns a clean snapshot, or null when the value is not a board at all. */
export function sanitizeSnapshot(value: unknown): BoardSnapshot | null {
  if (!isRecord(value) || !Array.isArray(value.columns) || !isRecord(value.cards)) return null;

  const columns = value.columns.map((column) => {
    if (!isRecord(column)) return null;
    if (typeof column.id !== 'string' || typeof column.title !== 'string') return null;
    if (!Array.isArray(column.cardIds) || !column.cardIds.every((id) => typeof id === 'string')) {
      return null;
    }
    return { id: column.id, title: column.title, cardIds: column.cardIds as string[] };
  });
  if (columns.some((column) => column === null)) return null;

  const cards: Record<string, Card> = {};
  for (const [key, raw] of Object.entries(value.cards)) {
    const card = normalizeCard(raw);
    if (card) cards[key] = card;
  }

  // Drop references to cards that no longer exist and keep each card in one column only.
  const seen = new Set<string>();
  const cleanColumns = (columns as NonNullable<(typeof columns)[number]>[]).map((column) => ({
    ...column,
    cardIds: column.cardIds.filter((id) => {
      if (!cards[id] || seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  }));

  return { columns: cleanColumns, cards };
}

/** Type guard kept for call sites that only need a yes/no answer. */
export function isBoardSnapshot(value: unknown): value is BoardSnapshot {
  return sanitizeSnapshot(value) !== null;
}
