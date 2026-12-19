import { expect, test } from '@playwright/test';

const FAKE_KEY = 'sk-ant-e2e-not-a-real-key';

function message(content: unknown[], stopReason: string) {
  return {
    id: 'msg_e2e',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  };
}

test('live mode sends the visitor key only to the Anthropic API and previews tool proposals', async ({ page }) => {
  // Put the key where the settings store keeps it: sessionStorage, for this tab only.
  await page.addInitScript((key) => {
    sessionStorage.setItem('kanban-ai-settings', JSON.stringify({ state: { mode: 'live', apiKey: key }, version: 0 }));
  }, FAKE_KEY);

  const seenRequests: Array<{ headers: Record<string, string>; body: Record<string, unknown> }> = [];
  await page.route('https://api.anthropic.com/v1/messages', async (route) => {
    const request = route.request();
    seenRequests.push({ headers: request.headers(), body: request.postDataJSON() as Record<string, unknown> });
    const reply =
      seenRequests.length === 1
        ? message(
            [{ type: 'tool_use', id: 'toolu_e2e', name: 'move_card', input: { card_id: 'card-2', column_id: 'done' } }],
            'tool_use',
          )
        : message([{ type: 'text', text: 'I proposed moving the onboarding guide to Done.' }], 'end_turn');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reply) });
  });

  await page.goto('/');
  await expect(page.getByText('AI: live (your key)')).toBeVisible();

  await page.getByRole('textbox', { name: 'Ask the board assistant' }).fill('move the onboarding guide to done');
  await page.getByRole('button', { name: 'Ask AI' }).click();

  await expect(page.getByText('I proposed moving the onboarding guide to Done.')).toBeVisible();
  await expect(page.getByText('Move "Write onboarding guide for new contributors" to Done')).toBeVisible();

  // The second request must carry the tool result from the first turn.
  expect(seenRequests).toHaveLength(2);
  const first = seenRequests[0];
  expect(first.headers.authorization).toBe(`Bearer ${FAKE_KEY}`);
  expect(first.headers['anthropic-dangerous-direct-browser-access']).toBe('true');
  expect(first.body.model).toBe('claude-opus-5-5');
  expect(first.body).not.toHaveProperty('thinking');
  expect(JSON.stringify(seenRequests[1].body.messages)).toContain('"tool_use_id":"toolu_e2e"');

  // The key must not be written to durable storage.
  const persisted = await page.evaluate(() => JSON.stringify(localStorage));
  expect(persisted).not.toContain(FAKE_KEY);
});

test('an invalid key shows a readable message instead of a stack trace', async ({ page }) => {
  await page.addInitScript((key) => {
    sessionStorage.setItem('kanban-ai-settings', JSON.stringify({ state: { mode: 'live', apiKey: key }, version: 0 }));
  }, FAKE_KEY);
  await page.route('https://api.anthropic.com/v1/messages', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }),
    }),
  );

  await page.goto('/');
  await page.getByRole('textbox', { name: 'Ask the board assistant' }).fill('list what is done');
  await page.getByRole('button', { name: 'Ask AI' }).click();

  await expect(page.getByText('The API key was rejected. Check it in AI settings.')).toBeVisible();
});
