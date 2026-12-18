# Kanban Board

A drag-and-drop Kanban board that keeps your cards across reloads and stays in sync between open browser tabs.

**Live demo:** https://efealco.github.io/DnD-Kanban-Board/

![Kanban board screenshot](docs/screenshot.png)

## Features

- **Drag and drop** cards between and within columns, with mouse, touch, or keyboard.
- **Create** a card from the Create dialog; it lands in the first column.
- **Remove** a card with its delete button.
- **Search** filters cards by title as you type.
- **Persistence:** the board is saved in `localStorage`, so it survives reloads.
- **Cross-tab sync:** changes in one tab appear in every other open tab immediately.
- **Demo data:** the first visit starts with a small, realistic board.

## Tech stack

| Area            | Technology                                              |
| --------------- | ------------------------------------------------------- |
| UI              | React 18, TypeScript, MUI 7                             |
| Drag and drop   | @dnd-kit/core, @dnd-kit/sortable                        |
| State           | Zustand with the `persist` middleware                   |
| Cross-tab sync  | BroadcastChannel, with a `storage`-event fallback       |
| Build           | Vite                                                    |
| Tests           | Vitest, Testing Library, jsdom                          |
| Lint            | ESLint (flat config), typescript-eslint, react-hooks    |
| CI / deploy     | GitHub Actions, GitHub Pages                            |

## Architecture & decisions

### Why Zustand with `persist`

The board is a small amount of normalised data (columns that hold ordered card ids, plus a map of cards). Several components read different slices of it, and drag handlers need to read the latest state outside of React rendering.

- **Zustand** keeps the store outside the React tree, so handlers can call `useBoardStore.getState()` and always see current data. Selectors subscribe each component only to the slice it renders, so moving one card does not re-render the whole board.
- **`persist`** handles reading and writing `localStorage` and rehydrating on load, so persistence is a single configuration option rather than hand-written serialisation.
- **Actions live in the store** (`addCard`, `removeCard`, `moveCard`). They can be unit-tested without rendering, and the UI never mutates state directly.

### Why BroadcastChannel

Cross-tab sync needs to push a change to other tabs as it happens. Two options were considered:

- **`storage` events alone** work everywhere, but they are a side effect of writing to `localStorage`, and the payload has to go through storage, which is awkward for a message bus.
- **BroadcastChannel** is a purpose-built message bus for same-origin tabs. It delivers messages to other tabs only, which keeps echo handling simple.

`src/board/sync.ts` uses BroadcastChannel when it is available and falls back to writing a dedicated `kanban-board:sync` key that the other tabs observe through the `storage` event. Each tab tags its messages with a source id and ignores its own. Incoming snapshots are validated before they are applied, and applying a remote snapshot does not re-broadcast it.

`localStorage` remains the source of truth for reloads. Sync only keeps live tabs current.

### How drag-and-drop state flows

1. The store holds `columns` (ordered card ids) and `cards` (id to card). Rendering reads only from the store.
2. `dragStart` records the active card id for the drag overlay.
3. `dragOver` moves the card to another column by calling `moveCard` as soon as the pointer crosses into it, so the preview and the stored order match.
4. `dragEnd` reorders within a column by calling `moveCard` with the target index.
5. Every store change is persisted and broadcast to other tabs, which render the same order.

Drag handlers never keep their own copy of the order. This avoids the common bug where the UI and the data drift apart after a cancelled or cross-column drag.

## Getting started

Requirements: Node.js 22 or later, and npm.

```bash
cd kanban
npm ci            # install dependencies
npm start         # dev server on http://localhost:3000
```

Other scripts (run from `kanban/`):

```bash
npm run test:run  # run the test suite once
npm test          # run tests in watch mode
npm run lint      # ESLint
npm run build     # type-check, then build to kanban/build
npm run preview   # serve the production build locally
```

To build for GitHub Pages under `/DnD-Kanban-Board/`:

```bash
VITE_BASE=/DnD-Kanban-Board/ npm run build
```

## Deployment

- `.github/workflows/ci.yml` runs lint, tests, and the build on pull requests and on pushes to `main`.
- `.github/workflows/deploy.yml` builds with `VITE_BASE=/DnD-Kanban-Board/` and publishes `kanban/build` to GitHub Pages on pushes to `main`, or manually via workflow dispatch.

## License

MIT. See [LICENSE](LICENSE).
