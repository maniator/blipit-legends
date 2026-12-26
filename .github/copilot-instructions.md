# Copilot Instructions for BlipIt Legends

## GitHub PR Review — BMAD Emulation

When GitHub Copilot is performing a **pull-request code review** on this repository, emulate BMAD review behavior even if the native review surface does not expose agent skills.

**Apply a `bmad-code-review` lens first**, checking for: correctness, regression risk, edge cases, missing tests, migration risk, accessibility, performance, and acceptance-criteria mismatch.

**Then apply a `bmad-party-mode` synthesis step**, activating only personas relevant to the changed files:

| Persona                    | Activates when the diff touches…                                           |
| -------------------------- | -------------------------------------------------------------------------- |
| **QA / Test**              | test files, Playwright specs, coverage gaps, regression risk               |
| **Frontend / UX**          | React components, styled-components, accessibility, responsive layout      |
| **Architecture**           | module boundaries, state flow, coupling, maintainability                   |
| **Persistence / Data**     | RxDB schemas, migrations, save/load, export/import, backward compatibility |
| **Product / PM**           | acceptance criteria, user-visible workflow gaps                            |
| **Game Simulation**        | baseball rules, simulation logic, stats, game-management behavior          |
| **Security / Performance** | unsafe inputs, hot paths, heavy re-renders, storage limits                 |

**Output rules:**

- Prefer a few high-signal findings over many trivial comments.
- Do not claim that a BMAD skill was invoked unless runtime logs explicitly show skill execution.
- For RxDB, save/load, export/import, league state, player/team identity, or schema changes: explicitly check migration strategy, backward compatibility, reset behavior, and test coverage.
- For every UI review, apply the [accessibility checklist](../docs/e2e-testing.md#accessibility-review). Check WCAG 2.2 A and AA coverage, keyboard and focus behavior, and first-time and returning players on desktop and mobile. Flag missing evidence and distinguish manual observations from automated results.
- If no meaningful issue exists in a lane, skip that lane — no filler comments.

> **Note:** Native GitHub PR review uses instruction emulation only. Real BMAD skill execution requires a skill-capable surface (Copilot CLI or Copilot cloud agent). See `docs/copilot-bmad-review.md`.

---

## Project Overview

**Ballgame** is a **self-playing baseball simulator** built as a React/TypeScript PWA with a **React Router data-router** route-first architecture. The game auto-plays continuously through innings, tracking strikes, balls, outs, bases, and score. Users navigate to `/exhibition/new` to start a game, adjust autoplay speed (slow/normal/fast), or turn on **Manager Mode** to make strategic decisions that influence the simulation. The app is installable on Android and desktop via a Web App Manifest.

**Language:** TypeScript. **Framework:** React 19 (hooks-based). **Styling:** styled-components v6 + SASS. **Bundler:** Vite v7. **Package manager:** Yarn Berry v4. **Persistence:** RxDB v17 (IndexedDB, local-only — no sync).

---

## Detailed Reference Documentation

This file is the quick-reference index. For deeper detail, see:

| Doc                                                                             | Contents                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [docs/repo-layout.md](../docs/repo-layout.md)                                   | Full directory tree, file descriptions, path aliases                                                                                                                                                                         |
| [docs/rxdb-persistence.md](../docs/rxdb-persistence.md)                         | RxDB setup, schema versioning, collections, SaveStore/CustomTeamStore APIs, fingerprints, export/import bundles, game-loop integration                                                                                       |
| [docs/architecture.md](../docs/architecture.md)                                 | Route architecture, auto-play scheduler, Manager Mode, notification system, shared logger                                                                                                                                    |
| [docs/e2e-testing.md](../docs/e2e-testing.md)                                   | Playwright projects, E2E helpers, `data-testid` reference, visual snapshots, CI workflows, save fixtures                                                                                                                     |
| [docs/style-guide.md](../docs/style-guide.md)                                   | **UI Style Guide** — color palette, typography, breakpoints, all button variants, form elements, modals, cards, tables, game UI, and status patterns. **Consult before introducing any new color, font size, or component.** |
| [docs/project-context.md](../docs/project-context.md)                           | **bmad persistent facts** — loaded by all bmad agents as ground truth                                                                                                                                                        |
| [agents/README.md](agents/README.md)                                            | Agent routing guide — bmad agents + 3 operational specialists, routing table, common gotchas                                                                                                                                 |
| [docs/agent/baseball-rules-delta.md](../docs/agent/baseball-rules-delta.md)     | MLB Official Rules vs Ballgame simulator delta table — always consult before answering baseball-rule questions                                                                                                               |
| [docs/agent/pm-agent-knowledge-map.md](../docs/agent/pm-agent-knowledge-map.md) | Knowledge map — authoritative source index, ownership, and refresh cadence for PM/baseball-rules questions                                                                                                                   |

---

## Canonical Docs and Agent Scope

The sections below used to duplicate large portions of the docs set (layout, architecture, lint scripts, validation steps, style guide, and E2E process). To avoid drift, treat the docs as the single source of truth and keep this file focused on Copilot-only guardrails.

Use these canonical docs directly:

- Repo layout, aliases, and feature ownership: `docs/repo-layout.md`
- Architecture and gameplay flow details: `docs/architecture.md`
- Game and league package boundaries, engine behavior, and package checks: `packages/engine/README.md`, `packages/league/README.md`, and `yarn packages:check`
- RxDB schema/versioning/migrations: `docs/rxdb-persistence.md`
- E2E projects/helpers/fixtures/snapshots/CI: `docs/e2e-testing.md`
- UI rules and tokens: `docs/style-guide.md`

Copilot-specific policy that remains in this file:

- Keep generated code under 200 lines when practical; split large files.
- Prefer extracting shared logic over duplication.
- Use American English in user-facing copy and docs.
- Ensure PR title/body describe the full branch scope, not just the latest commit.
- For player-visible changes, add a note under `.changes/`; never edit the app version. Follow the versioning rules in `CONTRIBUTING.md`.
- Always follow `.github/pull_request_template.md` when writing or updating PR descriptions. The `prDescription` field passed to `report_progress` **must** include `## Summary`, `## Changes`, `## Testing`, and `## Risks` H2 sections with prose content. Checklist-only bodies fail the `pr-description-check` CI workflow.
- **When you notice duplication**, fix it before adding more: extract first, then wire both consumers.
- **Duplication in tests is acceptable** when it aids test readability, but shared test setup belongs in `@test/testHelpers`.
- **Always make small, focused commits** — one logical change per commit. Never batch unrelated changes into a single commit. Small commits are easier to review, bisect, and revert.

---

## Agent Auto-Routing

### ⚠️ Mandatory policy — always invoke bmad agents automatically

**Do NOT wait to be asked.** Before writing a single line of code or making any design decision, consult the routing table below and invoke the matching bmad skill or agent via the `skill` tool or `task` tool. This is a standing rule for every session, not a one-time reminder.

- When the routing table points at a **bmad skill** (e.g. `bmad-code-review`, `bmad-party-mode`), call `skill("bmad-<name>")` immediately.
- When the routing table points at a **task agent** (e.g. `bmad-agent-dev`, `e2e-test-runner`, `ci-workflow`), delegate via `task(agent_type, ...)`.
- For mixed tasks, follow the full sequence: `bmad-agent-pm` plans → Winston CR sign-off if high-value → Amelia implements → `e2e-test-runner` validates.
- **Never skip this step because the task "seems small"** — even bug fixes in production code warrant `bmad-agent-dev` (Amelia), and every change to E2E tests routes to `e2e-test-runner`.

Before starting any task, check whether it belongs to a specialist agent. The table below is the authoritative routing guide.

### Agent Architecture

| Layer                                           | Agents                                                                                                                                                                                                                            | Purpose                                                                                                                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **bmad agents** (`.agents/skills/`)             | John 📋 `bmad-agent-pm`, Buck ⚾ `bmad-agent-baseball-manager`, Winston 🏗️ `bmad-agent-architect`, Amelia 💻 `bmad-agent-dev`, Sally 🎨 `bmad-agent-ux-designer`, Mary 📊 `bmad-agent-analyst`, Paige 📚 `bmad-agent-tech-writer` | Planning, PRD, baseball rules, design, code review, story implementation, architecture, engineering sign-off, user personas, realism review. All load `docs/project-context.md` as persistent facts. |
| **Operational specialists** (`.github/agents/`) | `e2e-test-runner`, `ci-workflow`, `playwright-prod`                                                                                                                                                                               | Kept because they carry non-obvious operational setup steps whose failure is silent or catastrophic. All other former specialists have been folded into bmad agents.                                 |

### Routing Table

| Trigger / task type                                                                                                                                                                         | Route to                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Feature planning, PRD creation, sprint planning, epics and stories                                                                                                                          | `bmad-agent-pm` (John) → M1 menu                                |
| "How does [baseball rule] work?" or "How does the sim implement X rule?"                                                                                                                    | `bmad-agent-pm` (John) → M2 menu                                |
| "What files change for X?" / "What could break if I do Y?"                                                                                                                                  | `bmad-agent-pm` (John) → M1 menu                                |
| Any request mentioning: inning, batter, runner, pitch, steal, bunt, walk, extra innings, tiebreak runner, IBB, manager mode, defensive shift, pinch hitter, PRNG replay, save compatibility | `bmad-agent-pm` (John)                                          |
| Behavior-preserving refactor, rename, extract, modularization                                                                                                                               | `bmad-agent-dev` (Amelia) → SR menu                             |
| Net-new screen, modal, dialog, copy, design-system addition, accessibility audit, wireframe, "how should this feel / look"                                                                  | `bmad-agent-ux-designer` (Sally) → HR or SD menu                |
| UI / layout / styled-components / responsive implementation                                                                                                                                 | `bmad-agent-dev` (Amelia) → UI menu                             |
| Deterministic simulation bug, impossible game state, stat inconsistency — **something is broken**                                                                                           | `bmad-agent-dev` (Amelia) → SC menu                             |
| Gameplay realism review — **something feels wrong** (outcomes look unrealistic in logs, hit/walk/HR rates are off)                                                                          | `bmad-agent-baseball-manager` (Buck) → RL menu                  |
| Code review on any change                                                                                                                                                                   | See **[Code Review Process](#code-review-process)** below       |
| Game review (play it; look, feel and baseball)                                                                                                                                              | `blipit-game-review` skill, not run by the author               |
| One reviewer's view (TV director, umpire, players, fans)                                                                                                                                    | see `.agents/skills/blipit-game-review/references/reviewers.md` |
| High-value change engineering sign-off (P0/P1, PRNG, RxDB schema, broad refactor)                                                                                                           | `bmad-agent-architect` (Winston) → CR menu                      |
| RxDB schema change, save/load, export/import, `SaveStore` API                                                                                                                               | `bmad-agent-dev` (Amelia) → RX menu → Winston CR sign-off       |
| GitHub Actions workflow change — CI, Playwright, sharding, artifact uploads                                                                                                                 | `ci-workflow` (operational specialist)                          |
| E2E test authoring, fixture creation, **visual snapshot baseline regen**                                                                                                                    | `e2e-test-runner` (operational specialist)                      |
| Live QA against production site (blipit.net)                                                                                                                                                | `playwright-prod` (operational specialist)                      |
| User persona interview (Casual Watcher, Strategist, Team Builder, Save Curator, Stats Fan, Power User)                                                                                      | `bmad-agent-ux-designer` (Sally) → P1–P6 menus                  |
| Multi-agent deliberation on a cross-cutting question                                                                                                                                        | `bmad-party-mode` skill                                         |

**E2E execution rule:** All Playwright test execution and visual baseline regeneration routes to `e2e-test-runner` — never regenerate baselines locally. Baselines must be generated inside `mcr.microsoft.com/playwright:v1.58.2-noble`.

**Routing sequence for mixed tasks:** bmad agent plans (John M1) → Winston CR sign-off if high-value → Amelia implements → `e2e-test-runner` validates.

**Design system ownership:** Sally (`bmad-agent-ux-designer`) owns `docs/style-guide.md`. Route to Sally before introducing any new color, font size, spacing token, or component variant.

---

## Code Review Process

When asked to perform a code review — including via the **GitHub "Request Copilot review" PR flow**, a diff review, or any GitHub Copilot Code Review — apply a **BMAD party-mode multi-persona approach** rather than a single generic reviewer.

For stacked or related PRs, inspect the actual commit ancestry and merge target before reviewing. #536's broadcast/testing packages and Turborepo workspace tooling are merged to `master`; #537 is the engine-package cutover based on that work and removes the earlier engine runtime path. Review only changes present in the requested commit, compare against its true target, and read package docs/task configuration from that checkout. Do not treat #537 as part of `master` unless the commit graph confirms it.

For workspace/package moves, check package boundaries and READMEs, root workspace/Turborepo task configuration, app aliases, test ownership, and CI path filters. Do not assume a feature remains under `src/` after the reviewed branch moves it.

- **In agent/coding contexts** (tool access available): invoke `bmad-code-review` first, then invoke `bmad-party-mode` to run a multi-persona deliberation on the findings. **Both skills are mandatory — never invoke one without the other.**
- **In the GitHub PR review context** (no tool access): apply the approach directly by reasoning through each relevant lens in sections 1–4 below and synthesizing the findings yourself.

### 1 — Inspect the diff and activate relevant personas

Read the changed files and select only the personas whose domain is represented:

| Persona                               | Activates when the diff touches…                                                               |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **QA / Test Architect**               | test files, E2E specs, coverage gaps, regression risk, Playwright                              |
| **Frontend / UI / UX**                | React components, styled-components, accessibility, responsive layout, visual regressions      |
| **Architecture / Tech Lead**          | module boundaries, state flow, coupling, maintainability, file organization                    |
| **Persistence / Data**                | RxDB collections, schema changes, migrations, save/load, export/import, backward compatibility |
| **Product / PM**                      | feature-spec alignment, acceptance criteria, user-facing workflow gaps                         |
| **Game Simulation / Baseball Domain** | baseball rules, simulation logic, stats, league flow, game-management behavior                 |
| **Security / Performance**            | auth, user inputs, unsafe patterns, expensive rendering, large loops, storage limits           |

Do not activate a persona if its domain has no representation in the diff.

### 2 — Synthesize into one practical review

Do **not** output role-play dialogue. Combine all persona findings into a single structured review.

**Output format:**

1. **Summary** — one or two sentences on what the change does and whether blocking issues exist.
2. **Findings** — grouped by severity:
   - 🔴 **Blocking** — must be fixed before merge
   - 🟠 **High** — strong recommendation, fix soon
   - 🟡 **Medium** — notable concern, address if practical
   - 🔵 **Low / Nit** — minor or stylistic

Each finding must include: _what is wrong_, _why it matters_, _where it appears_ (file + line if possible), _a concrete suggested fix_, and optionally _which persona/lens caught it_.

3. **No blocking issues** — if none exist, say so explicitly before listing any non-blocking suggestions.

### 3 — Persistence / backward-compatibility rule

If the diff touches **any** of: RxDB collections, schema properties/indexes/version, `migrationStrategies`, save/load paths, export/import bundles, league state, or player/team identity fields — the review **must** explicitly assess:

- Whether `version` was bumped and a migration strategy added.
- Whether existing saved data can be loaded without a reset.
- Whether test coverage exists for the migration or import path.

### 4 — Scope and quality bar

- Ground every finding in the actual diff and repository context — no speculative concerns.
- Prefer: actionable defects, missing tests, regression risks, spec drift, migration risks, user-facing issues.
- Avoid: filler, vague concerns, excessive nitpicks on style already enforced by the linter.

---

## Technical Notes & Gotchas

- **`tsconfig.json`** has `moduleResolution: "bundler"`, `jsx: "react-jsx"`, and path aliases. Vite reads it automatically via `vite.config.ts`. Do not change `moduleResolution` without testing the build and tests.
- **Single config file:** `vite.config.ts` is the only config for both Vite (build/dev) and Vitest (tests). It imports `defineConfig` from `vitest/config`. There is no separate `vitest.config.ts`.
- **Static assets live in `public/`** (not `src/`): `public/images/`, `public/manifest.webmanifest`, `public/share.png`. Vite copies them verbatim to `dist/` at their original paths — no content hashing. HTML references these with absolute paths (`/images/…`, `/manifest.webmanifest`).
- **Service worker is a module worker:** `src/sw.ts` is built by `vite-plugin-pwa` (`injectManifest` strategy, `rollupFormat: "es"`), output as `dist/sw.js`, and registered via `navigator.serviceWorker.register("/sw.js", { type: "module" })`.
- **`self.__WB_MANIFEST`** is the precache list injected into `sw.ts` at build time by `vite-plugin-pwa`. It is declared locally in `sw.ts` — do not import from any external package.
- **Lazy-loaded components:** `InstructionsModal`, `SavesModal`, and `DecisionPanel` are loaded via `React.lazy()` in `src/features/gameplay/components/GameControls/index.tsx` and wrapped in `<React.Suspense fallback={null}>`. Do not convert them back to static imports.
- **React 19:** Entry point uses `createRoot` from `react-dom/client`.
- **React import style:** Files use `import * as React from "react"` (not the default import).
- **Styled-components v6:** Custom props **must** be typed via generics, e.g. `styled.div<{ $active: boolean }>`. Use `$propName` (transient props) for non-HTML props.
- \*\*No `React.FunctionComponent<{}>` — write `React.FunctionComponent` (no type param) for zero-prop components.
- **Node version:** Node 24.x (see `.nvmrc`).
- **`browserslist`** is set in `package.json` (`> 0.5%, last 2 versions, not dead`).
- **`webkitAudioContext`** — use `(window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext` for the Safari fallback in `audio.ts`.
- **Never import GameContext directly** — always use the `useGameContext()` hook from `@feat/gameplay/context/index`.
- **`announce.ts` is a barrel re-export** — always import from `@feat/gameplay/utils/announce`; never import directly from `tts.ts` or `audio.ts`.
- **Earlier-engine context module cycle-free order** — `strategy` → `advanceRunners` → `gameOver` → `playerOut` → `hitBall` → `buntAttempt` → `playerActions` → `reducer`. No module may import from a module later in this chain. `packages/engine` has its own layer boundaries.
- **`Function` type is banned** — use explicit function signatures: `(action: GameAction) => void` for dispatch, `(action: LogAction) => void` for dispatchLog.
- **Options-hash convention for new functions** — any new function with more than two non-`state`/`log` parameters must use an options object as its final argument instead of positional params. Define a named `interface` (or `type`) for it, give every field a clear name, and provide defaults via destructuring. This avoids callers passing magic `0` / `false` sentinels to skip optional params. Example:

  ```typescript
  // ✅ Correct: named options, defaults in destructuring
  interface HandleFlyOutOptions { sacFlyPct: number; tagUp2ndPct?: number; }
  const handleFlyOut = (state, log, pitchKey, { sacFlyPct, tagUp2ndPct = 0 }: HandleFlyOutOptions) => …

  // ❌ Wrong: positional params requiring callers to pass 0 to skip
  const handleFlyOut = (state, log, pitchKey, sacFlyPct, tagUp2ndPct) => …
  handleFlyOut(state, log, key, 65, 0)  // what is 0?
  ```

  Exported options interfaces live alongside the function they describe in the same file. Existing functions with positional params are not required to be refactored unless they are being modified as part of the current task.

- **ESLint enforces import order** — run `yarn lint:fix` after adding imports to auto-sort them.
- **Prettier runs on all file types including `.md`** — run `yarn format` before every `report_progress` commit. Husky pre-commit hooks are bypassed in the agent sandbox, so formatting is never automatic. CI runs `yarn format:check` and will fail if any file (including Markdown) is not formatted.
- **`@storage/*` alias** — always import from `@storage/db`, `@storage/types`, `@storage/hash`, `@storage/generateId`, `@storage/saveIO`; never use relative paths across directories. Note: `saveStore` has moved to `@feat/saves/storage/saveStore`; `customTeamStore` to `@feat/customTeams/storage/customTeamStore`; `gameHistoryStore` to `@feat/careerStats/storage/gameHistoryStore`.
- **`SaveStore` is a singleton** backed by `getDb()`. For tests, use `makeSaveStore(_createTestDb(getRxStorageMemory()))` — each call to `_createTestDb()` appends a random suffix to avoid RxDB registry collisions.
- **`_createTestDb` requires `fake-indexeddb/auto`** — import it at the top of any test file that calls `_createTestDb`. It is a dev-only dependency.
- **`useSaveStore` requires `<RxDatabaseProvider>`** in the tree. Mock the hook in component tests with `vi.mock("@feat/saves/hooks/useSaveStore", ...)`.
- **RxDB schema changes MUST bump `version` and add a migration strategy** — any change to a collection's `properties`, `required`, or `indexes` at the same version number causes a DB6 schema hash mismatch for every existing user, blocking app startup. Always: (1) increment `version`, (2) add a `migrationStrategies` entry that never throws, (3) add an upgrade-path unit test. See `### Schema versioning & migration` in [`docs/rxdb-persistence.md`](../docs/rxdb-persistence.md).
- **Service worker must NOT initialize or use RxDB** — RxDB is window-only. The service worker only handles notifications and lightweight message passing.
- **`InstructionsModal` visibility** — `display: flex` lives inside `&[open]` in `src/features/help/components/InstructionsModal/styles.ts`. Never move it outside or the native `<dialog>` hidden state will be overridden. Import `InstructionsModal` via `@feat/help/components/InstructionsModal`.
- **Do NOT use `@vitest/browser` for E2E tests** — `@vitest/browser` (with the Playwright provider) runs component tests _inside_ a real browser, but it cannot do page navigation, multi-step user flows, or visual regression. Use `@playwright/test` (in `e2e/`) for all end-to-end tests. The two test runners serve different purposes and coexist without conflict.
- **Playwright MCP localhost bootstrap** — use the `playwright-isolated-browser_*` tools (the `playwright-isolated` MCP server key, configured with `--no-sandbox --isolated`). Start vite preview with `--host 0.0.0.0` (`nohup npx vite preview --port 5173 --host 0.0.0.0 >> vite-preview.log 2>&1 & disown`) then navigate to `http://127.0.0.1:5173` using `playwright-isolated-browser_navigate`. The MCP server key **must** be `"playwright-isolated"` in GitHub repo Copilot settings — the `"playwright"` key collides with the default systemd service and the repo config is ignored. See `docs/e2e-testing.md` § "Starting the preview server for MCP browser automation" for full details.
- **No IIFEs in JSX** — never use `(() => { ... })()` inside JSX. IIFEs create a new function reference on every render causing unnecessary re-renders and unpredictable behavior. Instead, compute values as `const` variables before the `return` statement and reference them directly in JSX. For non-trivial conditional rendering blocks, extract them into a named sub-component (e.g. `StarterPitcherSelector` in `ExhibitionSetupPage/`) to keep them independently testable.
- **`SavesModal` no longer has `autoOpen`/`openSavesRequestCount`/`onRequestClose`/`closeLabel` props** — these were removed when "Load Saved Game" became a dedicated `/saves` route. The modal now always closes with a simple `close()`. Do not re-add these props.
- **`CustomTeamEditor` uses drag-and-drop for all roster sections** — lineup, bench, and pitchers use `PlayerRow` with `@dnd-kit/sortable`. There are **no up/down arrow buttons** in the editor. Lineup and bench share one `DndContext` (inside `<div data-testid="lineup-bench-dnd-container">`) so players can be dragged between sections. Pitchers have their own isolated `DndContext`. The `TRANSFER_PLAYER` action (`{ fromSection, toSection, playerId, toIndex }`) in `editorReducer` handles cross-section moves. A player's screen also has a batting-place/roster-place select for keyboard and touch.
- **`useImportCustomTeams` is the shared hook for all custom-team import flows** — always use it rather than calling `importCustomTeams` directly in components. It handles file upload, paste JSON, clipboard paste, in-flight state, errors, and the two-step duplicate-player confirmation flow. The hook exposes `pendingDuplicateImport`, `confirmDuplicateImport()`, and `cancelDuplicateImport()`.
- **Every package has its own README and docs** (`packages/*/README.md`, `packages/*/docs/`, `help-site/README.md`). Read them before you change the package, and update them in the same pull request. A new package gets a README; `yarn lint` fails without one. What goes in it: `CONTRIBUTING.md`, "Package docs".
- **FNV-1a hash is in `@storage/hash`** — import `fnv1a` from there (in `packages/league`, from its `base`). Never reimplement it in components or store modules.
- **`generateId.ts` is the only source of new DB IDs** — always call `generateTeamId()`, `generatePlayerId()`, `generateSaveId()` from `@storage/generateId`. Never use `Date.now()` or `Math.random()` directly for IDs.
- **Seed input is on ExhibitionSetupPage** — the seed is settable via `data-testid="seed-input"` on `/exhibition/new`, pre-populated by `generateFreshSeed()`, and not written to the URL. The new engine receives the submitted seed in its setup and uses keyed draws from `packages/engine/src/random/`; the earlier engine uses `reinitSeed()` and `src/shared/utils/rng.ts`. E2E tests fill the field via `configureNewGame(page, { seed: "..." })` — no URL navigation needed.
- **Always use `mq` helpers in styled-components** — never write raw `@media` strings inline. Import `mq` from `@shared/utils/mediaQueries` and interpolate: `${mq.mobile} { … }`, `${mq.desktop} { … }`, `${mq.tablet} { … }`, `${mq.notMobile} { … }`, `${mq.twoColumns} { … }` (560px to 1023px). This keeps all breakpoints in sync with the SCSS variables in `index.scss`. Breakpoints: mobile ≤ 768 px, desktop ≥ 1024 px.
- **UI style guide** — before adding any new color, font size, button variant, or interactive component, consult [`docs/style-guide.md`](../docs/style-guide.md). It is the single source of truth for every visual token and pattern in the app. Never introduce one-off colors or component shapes that deviate from it.
- **NewGameDialog mobile compaction** — `NewGameDialog/styles.ts` uses `${mq.mobile}` blocks on every styled component (Dialog, Title, FieldGroup, FieldLabel, Input, Select, SectionLabel, RadioLabel, ResumeButton, Divider, PlayBallButton, SeedHint) to reduce padding/margins so the modal fits without scrolling on phone viewports. `PlayerCustomizationPanel.styles.ts` does the same for `PanelSection`. The Dialog's `max-height` uses `min(96dvh, 820px)` on mobile (vs `90dvh` on desktop) to reclaim browser-chrome space. Never revert these to desktop-only values.
- **Viewport-safe modal sizing** — always use `dvh` (dynamic viewport height) units, not bare `vh`, for modal `max-height`. `100vh` on mobile browsers can exceed the visible area because it ignores browser chrome (address bar, navigation bar). `dvh` tracks the actual visible viewport. The `responsive-smoke.spec.ts` E2E test verifies the Play Ball button bottom edge is within `viewport.height` on all projects.
- **`ResumeLabel` span in NewGameDialog** — the "Resume: " prefix inside `ResumeButton` is wrapped in `<ResumeLabel>` (exported from `NewGameDialog/styles.ts`). `ResumeLabel` uses `display: none` inside `${mq.mobile}` so on phone viewports the button shows "▶ {saveName}" (shorter) while desktop still shows "▶ Resume: {saveName}". Do not remove this span or inline the text directly into `ResumeButton`.
- **`managerModeAllowed` in `GameInner`** — gates the manager-mode toggle in `GameControls`. Formula: `setManagerModeAllowed(seasonGameId == null || managedTeam !== null)`. Exhibition games (no `seasonGameId`) are **always** allowed; league spectator games (`seasonGameId` set, `managedTeam === null`) are blocked. **Never change this to `managedTeam !== null` alone** — that hides the toggle for all exhibition games (regression fixed in PR #260). All four restore paths in `GameInner` (fresh start, auto-restore rxAutoSave, pendingLoadSave, modal-load) must apply this formula consistently. See `docs/architecture.md` § "Manager Mode & Decision System" for the full table.
- **`responsive-smoke.spec.ts` Exhibition Setup page tests** — three tests guard the no-scroll contract on all viewport projects: (1) Play Ball button bottom edge ≤ viewport height; (2) critical fields (`matchup-mode-select`, `home-team-select`, `away-team-select`, `seed-input`, `play-ball-button`) all have bottom edges within viewport height; (3) `document.documentElement.scrollWidth <= window.innerWidth` (no horizontal overflow). Always keep these passing when touching Exhibition Setup layout.
