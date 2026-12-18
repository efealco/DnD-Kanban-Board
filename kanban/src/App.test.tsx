import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';
import { createSeedBoard, useBoardStore } from './board';

function columnFor(title: string) {
  return screen.getByLabelText(`${title} column`);
}

describe('Board', () => {
  beforeEach(() => {
    useBoardStore.setState(createSeedBoard());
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
});
