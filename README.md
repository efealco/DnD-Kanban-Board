# Kanban Board with a Human-in-the-Loop AI Assistant

A drag-and-drop Kanban board in React 19 and TypeScript. It has a rich card model, keyboard accessibility, cross-tab sync, and an AI layer built on Claude tool use: you describe a change in plain language, review the proposed edits, and only then does the board change.

**Live demo:** https://efealco.github.io/DnD-Kanban-Board/ (runs in demo mode, no key needed)

![Board with the AI assistant and standup summary](docs/screenshot.png)

## Highlights

- **Natural-language command bar.** "Move all docs tasks to Done and add a card to review the release notes" becomes a list of proposed changes. Nothing applies until you click Apply.
- **AI task breakdown.** Suggests 3 to 7 subtasks for a card, returned as a validated structured output, then added as a checklist or as linked cards.
- **Streaming standup summary.** Streams a short report of what is done, in progress and at risk.
- **Demo or live.** The public site runs deterministic demo answers. Visitors can paste their own Anthropic key to use Claude. The key stays in the browser.
- **Rich cards.** Priority, labels, due date, description and checklist, edited in a side drawer. Overdue cards are flagged.
- **Accessible drag and drop.** Mouse, touch and keyboard (Space to pick up, arrows to move, Space to drop).
- **Dark and light mode.** Follows the system setting and can be switched from the header.
- **Responsive layout.** Four columns on wide screens, two on tablets, one on phones, with the navigation in a drawer below 900 px.
- **Persistence and sync.** `localStorage` with a versioned migration, and BroadcastChannel sync across tabs.

![AI command preview](docs/ai-command.png)

## AI architecture

```mermaid
flowchart LR
    UI["React UI<br/>CommandBar, CardDrawer, SummaryPanel"] --> P{"AIProvider"}
    P -->|"demo (default)"| D["Demo provider<br/>deterministic fixtures"]
    P -->|"live (visitor key)"| L["Live provider<br/>Claude Opus 5.5 via @anthropic-ai/sdk"]
    L -->|"strict tools, tool loop"| T["Tool calls"]
    D --> T
    T --> Z["zod validation<br/>runTool()"]
    Z --> PV["Proposals<br/>ProposedAction[]"]
    PV --> R["Review list<br/>user ticks, then Apply"]
    R --> S["Zustand store<br/>applyActions()"]
    S --> B["Board + localStorage + sync"]
```

- **One provider interface, two implementations.** `AIProvider` exposes `runCommand`, `breakDown` and `streamSummary`. Demo and live both satisfy it, so the UI does not know which one answered.
- **Tools map one-to-one to store actions.** `list_cards` (read-only), `create_card`, `move_card`, `update_card` and `delete_card` each validate their input with zod, then run through the same pure board operations the store uses. The demo provider also goes through this path, so its answers are checked the same way.
- **Proposals, not mutations.** A mutating tool call returns "proposed, not applied yet" to the model. Later calls in the same turn see the proposed board, so a move can reference a card created earlier.
- **Bounded loop.** The command loop stops after 8 round trips and reports a truncated result rather than looping.
- **Typed errors.** Refusals and max-token stops are handled explicitly (`stop_reason`). SDK errors (authentication, rate limit, connection) map to friendly messages.
- **Code-split live path.** The SDK loads only when a visitor enables live mode, so demo visitors never download it.

## Design decisions

**Why human-in-the-loop.** A model that edits your board directly is a bad failure mode: one misread sentence can delete or move work. Proposals are cheap to review, and the preview shows the exact resolved titles and columns. Each change can be unticked before applying. Apply reports anything that no longer matches the board.

**Why strict tools and zod.** Strict tool schemas make the API match the shape. Zod is still the source of truth, because the server-side schema alone does not enforce everything, such as calendar dates, maximum lengths and "at least one field" for updates. Failed validation goes back to the model as an error result, so it can correct itself.

**Why bring-your-own-key on a static site.** GitHub Pages cannot keep a secret. Anything bundled into the JavaScript is public, so the site never contains a key. Live mode asks the visitor for their own key, stores it in `sessionStorage` (per tab, cleared on close), and sends it only to `api.anthropic.com` using the SDK's explicit browser opt-in. The live path is loaded lazily, and a Playwright test checks that the key is not written to `localStorage`.

**Why Opus 5.5 with effort levels.** Opus 5.5 always thinks, and the depth is controlled with `output_config.effort`, not a thinking budget. Quick, bounded outputs (summaries, subtask lists) use `low`. Commands that may need several tool calls use `medium`. The code avoids parameters this model rejects: no `temperature`, no `budget_tokens`, no forced `tool_choice`, no prefill.

**Why a deterministic demo.** The public demo should work for everyone, every time, without a network call. The demo grammar covers a small set of command shapes and says so when it does not understand a request.

## Testing

| Layer | What it covers | Command |
| --- | --- | --- |
| Unit (Vitest) | Pure board operations, sanitising and migration, tool validation and proposals, live tool loop (mocked SDK client), refusal and max-token handling, error mapping, demo grammar | `npm run test:run` |
| Component (Testing Library) | Board rendering, search, create, card drawer edit, theme toggle, AI preview and apply, breakdown, streaming summary | `npm run test:run` |
| End-to-end (Playwright) | Create and persist, mouse drag and keyboard reorder, drawer edit, demo command preview and apply, summary, breakdown, live mode with a mocked Anthropic endpoint | `npm run e2e` |

CI runs lint, tests and build, then the e2e suite in a separate job.

## Getting started

Requirements: Node.js 22 or later.

```bash
cd kanban
npm ci
npm start              # dev server on http://localhost:3000
```

Scripts (run from `kanban/`):

```bash
npm run lint           # ESLint
npm run test:run       # unit and component tests
npm test               # tests in watch mode
npm run build          # type-check, then build to kanban/build
npm run preview        # serve the production build
npx playwright install --with-deps chromium   # once, for e2e
npm run e2e            # end-to-end tests (starts the dev server itself)
```

To try live mode locally, open the AI settings from the header, choose **Live**, and paste your key. It is kept only in this tab.

To build for GitHub Pages under `/DnD-Kanban-Board/`:

```bash
VITE_BASE=/DnD-Kanban-Board/ npm run build
```

## Project layout

```
kanban/src
  ai/        provider interface, demo and live providers, tools, prompts, settings
  board/     types, pure operations, store (Zustand persist v2), seed, sync
  components/Board, components/AI, components/ThemeToggle
kanban/e2e   Playwright specs
docs/        README screenshots
```

## Deployment

- `.github/workflows/ci.yml`: lint, unit tests, build, then e2e, on pull requests and on pushes to `main`.
- `.github/workflows/deploy.yml`: builds with `VITE_BASE=/DnD-Kanban-Board/` and publishes `kanban/build` to GitHub Pages.

## License

MIT. See [LICENSE](LICENSE).
