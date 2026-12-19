import type { BoardSnapshot, Card, Column } from './types';

function daysFromNow(days: number, now: Date): string {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A small, realistic board shown the first time the app loads. */
export function createSeedBoard(now: Date = new Date()): BoardSnapshot {
  const cards: Card[] = [
    {
      id: 'card-1',
      title: 'Set up CI pipeline for pull requests',
      description: 'Lint, test and build on every pull request before merge.',
      priority: 'high',
      labels: ['infra'],
      dueDate: daysFromNow(5, now),
      checklist: [
        { id: 'c1-1', text: 'Lint job', done: true },
        { id: 'c1-2', text: 'Test job', done: true },
        { id: 'c1-3', text: 'Build job', done: false },
      ],
      parentId: null,
    },
    {
      id: 'card-2',
      title: 'Write onboarding guide for new contributors',
      description: 'Cover local setup, the test commands and the branch workflow.',
      priority: 'medium',
      labels: ['docs'],
      dueDate: null,
      checklist: [],
      parentId: null,
    },
    {
      id: 'card-3',
      title: 'Design empty state for the archive view',
      description: '',
      priority: 'low',
      labels: ['design'],
      dueDate: null,
      checklist: [],
      parentId: null,
    },
    {
      id: 'card-4',
      title: 'Fix focus ring on mobile card actions',
      description: 'The delete button loses its focus outline under touch input.',
      priority: 'high',
      labels: ['bug', 'a11y'],
      dueDate: daysFromNow(-2, now),
      checklist: [],
      parentId: null,
    },
    {
      id: 'card-5',
      title: 'Review analytics dashboard requirements',
      description: '',
      priority: 'medium',
      labels: ['product'],
      dueDate: daysFromNow(10, now),
      checklist: [],
      parentId: null,
    },
    {
      id: 'card-6',
      title: 'Migrate build tooling to Vite',
      description: 'Done in the previous sprint; waiting on review of the deploy workflow.',
      priority: 'medium',
      labels: ['infra'],
      dueDate: null,
      checklist: [],
      parentId: null,
    },
    {
      id: 'card-7',
      title: 'Draft release notes for v1.0',
      description: '',
      priority: 'low',
      labels: ['docs'],
      dueDate: null,
      checklist: [],
      parentId: null,
    },
  ];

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
