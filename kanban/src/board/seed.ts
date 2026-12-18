import type { BoardSnapshot, Card, Column } from './types';

const cards: Card[] = [
  { id: 'card-1', title: 'Set up CI pipeline for pull requests' },
  { id: 'card-2', title: 'Write onboarding guide for new contributors' },
  { id: 'card-3', title: 'Design empty state for the archive view' },
  { id: 'card-4', title: 'Fix focus ring on mobile card actions' },
  { id: 'card-5', title: 'Review analytics dashboard requirements' },
  { id: 'card-6', title: 'Migrate build tooling to Vite' },
  { id: 'card-7', title: 'Draft release notes for v1.0' },
];

/** A small, realistic board shown the first time the app loads. */
export function createSeedBoard(): BoardSnapshot {
  const columns: Column[] = [
    { id: 'todo', title: 'To Do', cardIds: ['card-1', 'card-2', 'card-3'] },
    { id: 'in-progress', title: 'In Progress', cardIds: ['card-4', 'card-5'] },
    { id: 'in-review', title: 'In Review', cardIds: ['card-6'] },
    { id: 'done', title: 'Done', cardIds: ['card-7'] },
  ];

  return {
    columns,
    cards: Object.fromEntries(cards.map((card) => [card.id, card])),
  };
}
