import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { createSeedBoard, useBoardStore } from './board';
import { useAISettings } from './ai';

function columnFor(title: string) {
  return screen.getByLabelText(`${title} column`);
}

function cardIdsByTitle(title: string): string[] {
  const column = useBoardStore.getState().columns.find((candidate) => candidate.title === title);
  return column?.cardIds ?? [];
}

describe('Board', () => {
  beforeEach(() => {
    useBoardStore.setState(createSeedBoard());
    useAISettings.setState({ mode: 'demo', apiKey: '' });
  });

  it('renders the demo board with its columns and cards', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Kanban Board' })).toBeTruthy();
    for (const title of ['To Do', 'In Progress', 'In Review', 'Done']) {
      expect(columnFor(title)).toBeTruthy();
    }
    expect(within(columnFor('To Do')).getByText('Set up CI pipeline for pull requests')).toBeTruthy();
    expect(screen.queryByText(/^A\d+$/)).toBeNull();
  });

  it('creates a card in the first column from the Create dialog', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: '  Ship the flagship demo  ' } });
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Add card' }).closest('form')!);

    const todo = columnFor('To Do');
    expect(within(todo).getByText('Ship the flagship demo')).toBeTruthy();
    expect(useBoardStore.getState().columns[0].cardIds).toHaveLength(4);
  });

  it('filters cards by title with the search box', () => {
    render(<App />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Search cards' }), { target: { value: 'vite' } });

    expect(within(columnFor('In Review')).getByText('Migrate build tooling to Vite')).toBeTruthy();
    expect(screen.queryByText('Set up CI pipeline for pull requests')).toBeNull();
  });

  it('removes a card when its delete button is pressed', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Remove card: Draft release notes for v1.0' }));

    expect(screen.queryByText('Draft release notes for v1.0')).toBeNull();
    expect(useBoardStore.getState().columns[3].cardIds).toEqual([]);
  });

  it('edits a card in the drawer and saves the new fields', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit card: Design empty state for the archive view' }));
    const drawer = screen.getByRole('heading', { name: 'Edit card' }).closest('form')!;
    fireEvent.change(within(drawer).getByLabelText('Labels'), { target: { value: 'design, ux, ux' } });
    fireEvent.change(within(drawer).getByLabelText('Due date'), { target: { value: '2027-03-01' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));

    const saved = useBoardStore.getState().cards['card-3'];
    expect(saved.labels).toEqual(['design', 'ux', 'ux']);
    expect(saved.dueDate).toBe('2027-03-01');
  });

  it('toggles the colour theme through system, light and dark', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: /Theme: System/ });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Theme: Light/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Theme: Light/ }));
    expect(screen.getByRole('button', { name: /Theme: Dark/ })).toBeTruthy();
  });
});

describe('AI features in demo mode', () => {
  beforeEach(() => {
    useBoardStore.setState(createSeedBoard());
    useAISettings.setState({ mode: 'demo', apiKey: '' });
  });

  it('previews proposed changes for a command and applies them only after Apply', async () => {
    render(<App />);
    const doneBefore = cardIdsByTitle('Done');

    fireEvent.change(screen.getByRole('textbox', { name: 'Ask the board assistant' }), {
      target: { value: 'move all docs tasks to Done' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));

    const apply = await screen.findByRole('button', { name: 'Apply 1 change' });
    expect(screen.getByText('Move "Write onboarding guide for new contributors" to Done')).toBeTruthy();
    expect(cardIdsByTitle('Done')).toEqual(doneBefore);

    fireEvent.click(apply);

    expect(cardIdsByTitle('Done')).toContain('card-2');
    expect(screen.getByText(/Applied 1 of 1 change/)).toBeTruthy();
  });

  it('lets the user untick a proposal before applying', async () => {
    render(<App />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Ask the board assistant' }), {
      target: { value: 'move all docs tasks to Done' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: /Move "Write onboarding guide/ }));

    expect(screen.getByRole('button', { name: 'Apply 0 changes' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(cardIdsByTitle('Done')).not.toContain('card-2');
  });

  it('suggests subtasks for a card and adds them as a checklist', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit card: Set up CI pipeline for pull requests' }));
    const drawer = screen.getByRole('heading', { name: 'Edit card' }).closest('form')!;
    fireEvent.click(within(drawer).getByRole('button', { name: 'Suggest subtasks' }));
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Add as checklist' }));

    await waitFor(() => {
      expect(useBoardStore.getState().cards['card-1'].checklist.length).toBeGreaterThan(3);
    });
  });

  it('streams a standup summary from the board data', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));

    expect(await screen.findByText(/Done: 1 of 7 cards are complete/, {}, { timeout: 5000 })).toBeTruthy();
  });
});
