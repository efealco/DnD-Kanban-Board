import { expect, test, type Page } from '@playwright/test';

const column = (page: Page, title: string) => page.getByRole('region', { name: `${title} column` });
const card = (page: Page, title: string) => page.getByRole('group', { name: title, exact: true });

test.describe('board', () => {
  test('creates a card and keeps it after a reload', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Create' }).click();
    await page.getByLabel('Title').fill('Write the e2e report');
    await page.getByRole('button', { name: 'Add card' }).click();

    await expect(column(page, 'To Do').getByText('Write the e2e report')).toBeVisible();

    await page.reload();
    await expect(column(page, 'To Do').getByText('Write the e2e report')).toBeVisible();
  });

  test('drags a card to another column with the mouse and keeps the move after reload', async ({ page }) => {
    await page.goto('/');
    const source = card(page, 'Set up CI pipeline for pull requests');
    const target = column(page, 'Done');

    const from = await source.boundingBox();
    const to = await target.boundingBox();
    if (!from || !to) throw new Error('card or column is not laid out');

    await page.mouse.move(from.x + 40, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 30, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 25 });
    await page.mouse.up();

    await expect(target.getByRole('group', { name: 'Set up CI pipeline for pull requests' })).toBeVisible();

    await page.reload();
    await expect(column(page, 'Done').getByRole('group', { name: 'Set up CI pipeline for pull requests' })).toBeVisible();
  });

  test('reorders a card with the keyboard', async ({ page }) => {
    await page.goto('/');
    const todo = column(page, 'To Do');
    const source = card(page, 'Design empty state for the archive view');

    await source.focus();
    await page.keyboard.press('Space');
    // dnd-kit reports the active drag in a live region; wait for it so the arrow keys reach the drag handler.
    await expect(page.getByText(/Draggable item card-/)).toBeAttached();
    // dnd-kit processes each key on its own frame; a short settle keeps the sequence intact under parallel load.
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(150);
    await page.keyboard.press('Space');

    await expect(todo.getByRole('group').nth(0)).toHaveAccessibleName('Design empty state for the archive view');
    await expect(todo.getByRole('group').nth(1)).toHaveAccessibleName('Set up CI pipeline for pull requests');
  });

  test('edits a card in the drawer and persists the change', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: 'Edit card: Draft release notes for v1.0' }).click();
    const drawer = page.getByRole('heading', { name: 'Edit card' });
    await drawer.locator('xpath=ancestor::form').getByLabel('Priority').click();
    await page.getByRole('option', { name: 'High priority' }).click();
    await page.getByRole('button', { name: 'Save' }).click();

    await page.reload();
    await expect(card(page, 'Draft release notes for v1.0').getByText('High priority')).toBeVisible();
  });
});

test.describe('AI assistant (demo mode)', () => {
  test('previews a proposed command and applies it only after approval', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('textbox', { name: 'Ask the board assistant' }).fill(
      'move all docs tasks to Done and add a card to review the release notes',
    );
    await page.getByRole('button', { name: 'Ask AI' }).click();

    const preview = page.getByRole('list').filter({ has: page.getByText('Move "Write onboarding guide') });
    await expect(preview).toBeVisible();
    await expect(preview.getByText('Create "Review the release notes" in To Do')).toBeVisible();
    await expect(column(page, 'Done').getByRole('group', { name: 'Write onboarding guide for new contributors' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Apply 2 changes' }).click();

    await expect(column(page, 'Done').getByRole('group', { name: 'Write onboarding guide for new contributors' })).toBeVisible();
    await expect(column(page, 'To Do').getByRole('group', { name: 'Review the release notes' })).toBeVisible();
  });

  test('streams a standup summary', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.getByText(/Done: 1 of 7 cards are complete/)).toBeVisible({ timeout: 10_000 });
  });

  test('suggests subtasks and adds them as a checklist', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Edit card: Set up CI pipeline for pull requests' }).click();
    await page.getByRole('button', { name: 'Suggest subtasks' }).click();
    await page.getByRole('button', { name: 'Add as checklist' }).click();

    await expect(page.getByText('Choose the CI runner and cache strategy')).toBeVisible();
  });
});
