/**
 * Demo provider: deterministic, offline answers so the public GitHub Pages
 * build works without a key. Commands are interpreted with a small grammar and
 * the resulting tool calls go through the same `runTool` validation as live mode.
 */
import type { BoardSnapshot, Card, ColumnId } from '../board/types';
import { SubtaskPlanSchema, type Subtask } from './schemas';
import type { AIProvider, CommandResult } from './provider';
import { createToolSession, runTool, type ToolSession } from './tools';

export interface DemoOptions {
  /** Simulated latency before each answer, in milliseconds. */
  delayMs?: number;
  /** Used for the summary's date arithmetic; tests pass a fixed value. */
  now?: () => Date;
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Words that describe a set of cards rather than name one. */
const FILLER = new Set(['all', 'the', 'my', 'any', 'every', 'tasks', 'task', 'cards', 'card', 'items', 'item']);

/** Simple synonym sets so "docs" also matches cards titled "Draft release notes". */
const SYNONYMS: Record<string, string[]> = {
  docs: ['doc', 'guide', 'readme', 'release notes', 'onboarding'],
  bugs: ['bug', 'fix', 'regression'],
  infra: ['ci', 'build', 'deploy', 'pipeline', 'vite'],
  design: ['design', 'empty state', 'ui'],
};

function subjectTerm(raw: string): string {
  return raw
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word && !FILLER.has(word))
    .join(' ');
}

function matchesTerm(card: Card, term: string): boolean {
  const haystack = [card.title, card.description, ...card.labels].join(' ').toLowerCase();
  return [term, ...(SYNONYMS[term] ?? [])].some((word) => haystack.includes(word));
}

function cardsMatching(board: BoardSnapshot, term: string): Card[] {
  return board.columns
    .flatMap((column) => column.cardIds)
    .map((id) => board.cards[id])
    .filter((card): card is Card => Boolean(card))
    .filter((card) => !term || matchesTerm(card, term));
}

function findColumn(board: BoardSnapshot, name: string): ColumnId | undefined {
  const wanted = name.trim().toLowerCase();
  const column =
    board.columns.find((candidate) => candidate.title.toLowerCase() === wanted) ??
    board.columns.find((candidate) => candidate.title.toLowerCase().includes(wanted));
  return column?.id;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Clause = (text: string, session: ToolSession, notes: string[]) => boolean;

const CLAUSES: Clause[] = [
  // "move all docs tasks to Done"
  (text, session, notes) => {
    const match = text.match(/^(?:move|send)\s+(.+?)\s+to\s+(?:the\s+)?(.+?)\.?$/i);
    if (!match) return false;
    const columnId = findColumn(session.working, match[2]);
    if (!columnId) {
      notes.push(`There is no column called "${match[2]}".`);
      return true;
    }
    const term = subjectTerm(match[1]);
    const cards = cardsMatching(session.working, term);
    if (cards.length === 0) notes.push(`No cards matched "${match[1].trim()}".`);
    for (const card of cards) {
      if (session.working.columns.find((column) => column.id === columnId)?.cardIds.includes(card.id)) continue;
      runTool(session, 'move_card', { card_id: card.id, column_id: columnId });
    }
    return true;
  },

  // "add a card to review the release notes" / "add a card to Done for ..."
  (text, session) => {
    const match = text.match(/^(?:add|create)\s+(?:a|an|another|one|new)?\s*(?:card|task|item)\s*(?:to|for|about|titled|called|that says)?\s*(.+?)\.?$/i);
    if (!match) return false;
    let title = match[1];
    let column = session.working.columns[0];
    const inColumn = title.match(/^(.*?)\s+in (?:the )?(.+?)(?: column)?$/i);
    if (inColumn) {
      const columnId = findColumn(session.working, inColumn[2]);
      if (columnId) {
        title = inColumn[1];
        column = session.working.columns.find((candidate) => candidate.id === columnId) ?? column;
      }
    }
    if (column) runTool(session, 'create_card', { title: capitalise(title.trim()), column_id: column.id });
    return true;
  },

  // "set all bug cards to high priority"
  (text, session, notes) => {
    const match = text.match(/^(?:set|make|mark)\s+(.+?)\s+(?:to|as)\s+(high|medium|low)(?:\s+priority)?\.?$/i);
    if (!match) return false;
    const cards = cardsMatching(session.working, subjectTerm(match[1]));
    if (cards.length === 0) notes.push(`No cards matched "${match[1].trim()}".`);
    for (const card of cards) {
      runTool(session, 'update_card', { card_id: card.id, priority: match[2].toLowerCase() });
    }
    return true;
  },

  // "delete the stale cards" (requires a named subject, so "delete all" is refused)
  (text, session, notes) => {
    const match = text.match(/^(?:delete|remove)\s+(.+?)\.?$/i);
    if (!match) return false;
    const term = subjectTerm(match[1]);
    if (!term) {
      notes.push('Name the cards to delete, for example "delete the release notes card".');
      return true;
    }
    const cards = cardsMatching(session.working, term);
    if (cards.length === 0) notes.push(`No cards matched "${match[1].trim()}".`);
    for (const card of cards) runTool(session, 'delete_card', { card_id: card.id });
    return true;
  },

  // "what is in progress?" / "list the done cards"
  (text, session, notes) => {
    if (!/^(?:list|show|what|which)\b/i.test(text)) return false;
    const column = session.working.columns.find((candidate) => text.toLowerCase().includes(candidate.title.toLowerCase()));
    const columns = column ? [column] : session.working.columns;
    for (const candidate of columns) {
      const titles = candidate.cardIds
        .map((id) => session.working.cards[id]?.title)
        .filter(Boolean);
      notes.push(`${candidate.title} (${titles.length}): ${titles.join('; ') || 'no cards'}.`);
    }
    return true;
  },
];

const HELP =
  'Demo mode understands: "move <topic> tasks to <column>", "add a card to <title>", "set <topic> cards to high priority", "delete <topic> cards", and "list <column>". Add an API key in AI settings for free-form requests.';

/** Splits "a and b" into clauses, keeping only splits before a known verb. */
function splitClauses(message: string): string[] {
  return message
    .split(/\s*(?:,|;|\band then\b|\band\b)\s*(?=(?:move|send|add|create|delete|remove|set|make|mark|list|show|what|which)\b)/i)
    .map((clause) => clause.trim())
    .filter(Boolean);
}

export function createDemoProvider(options: DemoOptions = {}): AIProvider {
  const delayMs = options.delayMs ?? 600;
  const now = options.now ?? (() => new Date());

  return {
    mode: 'demo',

    async runCommand({ message, board, signal }): Promise<CommandResult> {
      await wait(delayMs, signal);
      const session = createToolSession(board);
      const notes: string[] = [];
      let unhandled = false;

      for (const clause of splitClauses(message)) {
        const handled = CLAUSES.some((handle) => handle(clause, session, notes));
        if (!handled) {
          unhandled = true;
          notes.push(`Could not understand "${clause}".`);
        }
      }

      const count = session.proposals.length;
      const summary = count > 0 ? `Proposed ${count} change${count === 1 ? '' : 's'}. Review them below and click Apply.` : '';
      const parts = [summary, ...notes];
      if (count === 0 && (notes.length === 0 || unhandled)) parts.push(HELP);
      return { reply: parts.filter(Boolean).join(' '), proposals: session.proposals, truncated: false };
    },

    async breakDown({ card, signal }): Promise<Subtask[]> {
      await wait(delayMs, signal);
      const fixture = BREAKDOWN_FIXTURES.find((entry) => entry.match.test(`${card.title} ${card.labels.join(' ')}`));
      const plan = SubtaskPlanSchema.parse({ subtasks: fixture?.subtasks ?? GENERIC_SUBTASKS });
      return plan.subtasks;
    },

    async streamSummary({ board, signal, onText }): Promise<string> {
      await wait(delayMs / 2, signal);
      const text = buildSummary(board, now());
      for (const chunk of text.split(/(\s+)/)) {
        if (!chunk) continue;
        await wait(18, signal);
        onText(chunk);
      }
      return text;
    },
  };
}

const GENERIC_SUBTASKS: Subtask[] = [
  { title: 'Clarify scope and acceptance criteria', description: 'Agree on what done looks like before writing code.' },
  { title: 'Implement the core change', description: 'Deliver the smallest version that meets the criteria.' },
  { title: 'Write tests for the new behaviour', description: 'Cover the happy path and the main failure case.' },
  { title: 'Review and address feedback', description: 'Ask a teammate to review and resolve comments.' },
];

const BREAKDOWN_FIXTURES: Array<{ match: RegExp; subtasks: Subtask[] }> = [
  {
    match: /\b(ci|pipeline|build|deploy)\b/i,
    subtasks: [
      { title: 'Choose the CI runner and cache strategy', description: 'Pick the runner image and what to cache between runs.' },
      { title: 'Add lint and test jobs', description: 'Run the same commands locally and in CI.' },
      { title: 'Add a build job that uploads an artifact', description: 'Publish the production build for later stages.' },
      { title: 'Require green checks before merge', description: 'Turn the new jobs into required status checks.' },
    ],
  },
  {
    match: /\b(doc|docs|guide|readme|release notes|onboarding)\b/i,
    subtasks: [
      { title: 'Outline the sections with the owner', description: 'Agree on the audience and the table of contents.' },
      { title: 'Draft the first version', description: 'Write the content without polishing the wording yet.' },
      { title: 'Check every command against a clean checkout', description: 'Run each step as a newcomer would.' },
      { title: 'Publish and link it from the README', description: 'Make the new page easy to find.' },
    ],
  },
  {
    match: /\b(bug|fix|focus|a11y|accessib\w*)\b/i,
    subtasks: [
      { title: 'Reproduce the problem in a test', description: 'Write a failing test or a reliable manual repro first.' },
      { title: 'Fix the root cause', description: 'Change the smallest part of the code that causes it.' },
      { title: 'Check keyboard and screen reader behaviour', description: 'Confirm the fix works without a mouse.' },
    ],
  },
];

function buildSummary(board: BoardSnapshot, today: Date): string {
  const todayIso = today.toISOString().slice(0, 10);
  const columns = board.columns.map((column) => ({
    title: column.title,
    cards: column.cardIds.map((id) => board.cards[id]).filter((card): card is Card => Boolean(card)),
  }));
  const total = columns.reduce((sum, column) => sum + column.cards.length, 0);
  const inProgress = columns.filter((column) => /progress|review|doing/i.test(column.title));
  const done = columns.filter((column) => /done|complete|shipped/i.test(column.title));
  const open = columns.filter((column) => !done.includes(column));
  const overdue = open.flatMap((column) => column.cards).filter((card) => card.dueDate && card.dueDate < todayIso);
  const urgent = open
    .flatMap((column) => column.cards)
    .filter((card) => card.priority === 'high' && !overdue.includes(card));

  const names = (cards: Card[]) => (cards.length ? cards.map((card) => `"${card.title}"`).join(', ') : 'nothing');
  const doneCards = done.flatMap((column) => column.cards);
  const progressCards = inProgress.flatMap((column) => column.cards);

  return [
    `Done: ${doneCards.length} of ${total} cards are complete, including ${names(doneCards.slice(0, 2))}.`,
    `In progress: ${names(progressCards)}.`,
    `Risks: ${overdue.length} overdue${overdue.length ? ` (${names(overdue)})` : ''}; ${urgent.length} high-priority card${urgent.length === 1 ? '' : 's'} still open${urgent.length ? ` (${names(urgent)})` : ''}.`,
  ].join('\n\n');
}
