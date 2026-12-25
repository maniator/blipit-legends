# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Ballgame** is a self-playing baseball simulator PWA. Users watch auto-played games and optionally enable **Manager Mode** to make real-time strategic decisions (steal, bunt, pinch-hit, defensive shift, IBB). The app is fully installable via Web App Manifest.

**Stack:** React 19 · TypeScript · Vite v7 · Vitest · Playwright · styled-components v6 · React Router v7 · RxDB v17 (IndexedDB) · Yarn Berry v4 · Node 24

## Commands

```bash
yarn dev                    # dev server at localhost:5173
yarn build                  # production build to dist/
yarn dev:deploy             # build + vite preview
yarn dev:help               # help site (help-site/) dev server
yarn build:help             # build the help into public/help/ (yarn build does this too)

yarn test                   # run all unit tests once (Vitest)
yarn test src/path/file.test.ts   # run a single unit test file
yarn test -- --watch src/path/file.test.ts  # watch mode
yarn test:coverage          # unit tests with coverage (90% lines/functions/statements, 80% branches)

yarn test:e2e               # build + run 8 normal Playwright projects (2 more are opt-in)
yarn test:e2e:ui            # Playwright interactive UI
yarn test:e2e:update-snapshots  # regenerate visual snapshots (must run inside Playwright Docker container)

yarn lint                   # ESLint
yarn lint:fix               # ESLint with auto-fix (also sorts imports)
yarn format                 # Prettier
yarn format:check           # Prettier check only
yarn typecheck              # TypeScript check for src/
yarn typecheck:e2e          # TypeScript check for e2e/
yarn packages:check         # Type-check and test workspace packages
yarn check:circular-deps    # Madge circular dependency analysis
```

Pre-commit hooks (Husky + lint-staged) auto-run ESLint fix, Prettier, and Vitest on staged files.

A pull request that changes what players get needs a note in `.changes/`, and never edits the version. Merges go to staging, releases to blipit.net: "Versioning" in `CONTRIBUTING.md`.

## Detailed Reference Docs

| Doc                                           | Contents                                                                                                                                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/repo-layout.md`                         | Full directory tree, path aliases, feature ownership                                                                                                                                      |
| `docs/architecture.md`                        | Route architecture, auto-play scheduler, Manager Mode, notifications                                                                                                                      |
| `docs/rxdb-persistence.md`                    | RxDB setup, schema versioning/migrations, SaveStore/CustomTeamStore APIs                                                                                                                  |
| `docs/e2e-testing.md`                         | Playwright projects, helpers, `data-testid` reference, visual snapshots, CI                                                                                                               |
| `docs/style-guide.md`                         | **Consult before any new color, font size, or component** — owned by Sally (`bmad-agent-ux-designer`); color palette, typography, breakpoints, all button variants, forms, modals, tables |
| `packages/*/README.md`, `help-site/README.md` | **Read before changing that package** and keep up to date with it; deeper docs in `packages/*/docs/`                                                                                      |
| `docs/project-context.md`                     | **bmad persistent facts** — loaded by all bmad agents; routing table, critical code rules                                                                                                 |
| `.github/copilot-instructions.md`             | Technical gotchas, code conventions, full agent routing table                                                                                                                             |
| `.github/agents/README.md`                    | Agent routing guide — bmad agents + 3 operational specialists                                                                                                                             |
| `AGENTS.md`                                   | Thin routing pointer to all canonical agent sources                                                                                                                                       |

## Architecture

### Route Structure

Routes are defined in `src/router.tsx` using `createBrowserRouter`. `AppShell` is a pure layout component that passes navigation callbacks via outlet context — it does **not** mount the game persistently. The game lives at `/game` and mounts/unmounts with the route.

| Route                                        | Component                                                |
| -------------------------------------------- | -------------------------------------------------------- |
| `/`                                          | `HomeScreen`                                             |
| `/exhibition/new`                            | `ExhibitionSetupPage` — new game entry point             |
| `/game`                                      | `GamePage` — mounts on entry, unmounts on navigate-away  |
| `/game/league/:seasonGameId`                 | `LeagueGamePage` — one league game, back to its schedule |
| `/saves`                                     | `SavesPage`                                              |
| `/teams`, `/teams/new`, `/teams/:id/edit`    | `ManageTeamsScreen`                                      |
| `/help/…`                                    | Static Starlight site in `help-site/` (not React)        |
| `/stats/:teamId`, `/stats/players/:playerId` | Career stats pages                                       |

`InstructionsModal`, `SavesModal`, and `DecisionPanel` are lazy-loaded via `React.lazy()` in `GameControls/index.tsx`.

### Gameplay Context (Simulation Engine)

On current `master`, `packages/engine` (`@blipit/engine`) plays every new game: rules, players' decisions and the ball. `src/features/gameplay/engineAdapter/` connects it to the screens. The earlier engine in `src/features/gameplay/context/` remains for old saves and as a fallback. The #537 engine-package cutover removes that runtime path; check the checked-out branch's architecture and persistence docs before relying on compatibility behavior.

On current `master`, `src/features/gameplay/context/` holds the screens' state and the earlier engine, which remains for old saves and load fallback. State lives in React Context backed by `useReducer` — not Redux. A separate `logReducer` tracks play-by-play announcements. The #537 cutover branch removes the earlier engine runtime; follow that branch's docs and source.

**Cycle-free module order (enforced — do not break):**
`strategy` → `advanceRunners` → `gameOver` → `playerOut` → `hitBall` → `buntAttempt` → `playerActions` → `reducer`

No module may import from a module later in this chain.

Auto-play is driven by `useAutoPlayScheduler` — a speech-gated `setTimeout` loop that calls `handlePitch()` and pauses for Manager Mode decisions.

### Persistence

| What                                                  | Where                                                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Earlier-engine saves + event log                      | RxDB (`saves` + `events` collections)                                                              |
| New-engine games + events                             | RxDB (`engineGames` + `engineEvents` collections)                                                  |
| Custom teams                                          | RxDB (`teams` + `players` collections)                                                             |
| Career stats                                          | RxDB (`completedGames`, `batterGameStats` + `pitcherGameStats` collections)                        |
| League seasons and engine games                       | RxDB (`seasons`, `seasonTeams`, `seasonGames`, `seasonPlayerState`, `engineGames`, `engineEvents`) |
| UI preferences (speed, volume, managerMode, strategy) | `localStorage`                                                                                     |

On current `master`, earlier-engine game state is flushed to RxDB on `GamePage` unmount via `useRxdbGameSync`; engine-package games use the engine game keeper and `EngineGameStore`. **RxDB schema changes MUST bump `version` and add a migration strategy** — same-version schema changes cause a DB6 hash mismatch for all existing users. For the #537 cutover, inspect the branch's old-save migration and unavailable-save behavior.

### Seeded Randomness

New games use keyed draws from `packages/engine/src/random/`: the same seed and draw key always give the same number, and the engine saves its seed rather than a mutable PRNG stream. Older-engine saves use the sequential PRNG in `src/shared/utils/rng.ts` and preserve its state for mid-game resumes. Never use `Math.random()` for simulation.

## Critical Code Conventions

- **Never import `GameContext` directly** — use the `useGameContext()` hook from `@feat/gameplay/context/index`.
- **Always import from `@feat/gameplay/utils/announce`** — `announce.ts` is a barrel re-export over `tts.ts` and `audio.ts`.
- **`Function` type is banned** — use explicit signatures: `(action: GameAction) => void`.
- **Options-hash for new functions with >2 non-`state`/`log` params** — use a named options interface with destructured defaults, not positional magic numbers.
- **Never write raw `@media` strings** — use `mq` helpers from `@shared/utils/mediaQueries`: `${mq.mobile}`, `${mq.desktop}`, `${mq.tablet}`, `${mq.notMobile}`. Breakpoints: mobile ≤768px, desktop ≥1024px.
- **Always use `dvh` not `vh`** for modal `max-height` — `vh` ignores browser chrome on mobile.
- **No IIFEs in JSX** — compute values as `const` before `return`; extract non-trivial blocks into named sub-components.
- **`React.FunctionComponent` with no type param** for zero-prop components (not `React.FunctionComponent<{}>`).
- **`import * as React from "react"`** — not the default import.
- **Styled-components transient props** — non-HTML props must use `$propName` prefix and be typed via generics: `styled.div<{ $active: boolean }>`.
- **Always use `mq` helpers** — before adding new visual tokens, consult `docs/style-guide.md`.
- **`@storage/*` alias** — import from `@storage/db`, `@storage/types`, `@storage/hash`, `@storage/generateId`, `@storage/saveIO`; never relative paths across directories.
- **`generateId.ts` is the only source of DB IDs** — use `generateTeamId()`, `generatePlayerId()`, `generateSaveId()`. Never `Date.now()` or `Math.random()` for IDs.
- **`fnv1a` hash from `@storage/hash`** (in `packages/league`, from its `base`) — never reimplement it.
- **Every package has its own README and docs** (`packages/*/README.md`, `packages/*/docs/`, `help-site/README.md`). Read them before you change the package, and update them in the same pull request. A new package gets a README; `yarn lint` fails without one. What goes in it: `CONTRIBUTING.md`, "Package docs".
- **Team, stat and season rules live in `packages/league`** (`@blipit/league`); the old paths in `src/` pass them on. See `docs/project-context.md`.
- **3D drawing code lives in `packages/scene3d`** (`@blipit/scene3d`): models, movements, ballpark, cameras. It imports nothing from the app; `packages/broadcast/src` reads the game and tells it what to draw. For future package moves, use `docs/repo-layout.md` and the package README in the checked-out branch.
- Run `yarn lint:fix` after adding imports to auto-sort them.

## Visits by Claude don't count

- Open `blipit.net` and `staging.blipit.net` with `?count=off`, in every new browser tab, so that the visit stays out of the players' numbers. Only to check the counting itself, use `?count=test&utm_source=setup_<word>`, in as few visits as that takes. How it works: `docs/analytics.md`, "Tests and AI visits".

## Testing Notes

- Unit tests co-located with source files; `@test/testHelpers` for shared setup.
- E2E tests in `e2e/tests/` use `@playwright/test` against a `vite preview` build (production, not dev server).
- For RxDB tests: import `fake-indexeddb/auto` at top of file, use `makeSaveStore(_createTestDb(getRxStorageMemory()))`.
- Visual regression snapshots must be regenerated inside the Playwright Docker container only.
- Do not use `@vitest/browser` for E2E tests — use Playwright in `e2e/`.
