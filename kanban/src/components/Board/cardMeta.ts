import type { Card, Priority } from '../../board';

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
};

export const PRIORITY_COLOR: Record<Priority, 'error' | 'warning' | 'default'> = {
  high: 'error',
  medium: 'warning',
  low: 'default',
};

/** True when the card has a due date before `today` (both as YYYY-MM-DD). */
export function isOverdue(dueDate: string | null, today: string): boolean {
  return dueDate !== null && dueDate < today;
}

export function todayIso(now: Date = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function checklistProgress(card: Card): string | null {
  if (card.checklist.length === 0) return null;
  const done = card.checklist.filter((item) => item.done).length;
  return `${done}/${card.checklist.length} done`;
}
