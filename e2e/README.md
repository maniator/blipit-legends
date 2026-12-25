# E2E Tests

This directory contains [Playwright](https://playwright.dev/) end-to-end tests for Ballgame.

## Running tests locally

### Prerequisites

Run `yarn build` before running E2E tests — tests serve the **production build** via
`vite preview` (not the dev server). This avoids RxDB dev-mode hanging in headless Chromium.

### Commands

```bash
# Build + run all tests headlessly (8 normal projects; screenshots and database recording are opt-in)
yarn test:e2e

# Open Playwright UI mode — interactive step-through, traces, time-travel debugger
yarn test:e2e:ui

# Regenerate visual regression baseline snapshots after intentional UI changes
yarn test:e2e:update-snapshots
```

### Running a subset

```bash
# Single spec file
npx playwright test e2e/tests/smoke.spec.ts

# Single Playwright project (e.g. desktop Chromium only)
npx playwright test --project=desktop

# Headed mode (see the browser window)
npx playwright test --headed --project=desktop

# Run determinism tests only (always desktop Chromium)
npx playwright test --project=determinism
```

## Inspecting traces and artifacts

Traces are captured on the first retry of a failed test (CI) and on any failure when
retries are configured locally. Screenshots are captured on all failures. Videos are
retained for failed tests locally, and recorded only on the first retry in CI.

Local runs write a line report plus JSON at `playwright-report/report.json`.
CI shards write blob reports, and the merge job produces the HTML
`playwright-report-merged` artifact. Raw `test-results/` are uploaded by a failed shard.
Download reports from the GitHub Actions summary page.

## Updating visual snapshots

After an intentional UI change that alters the baseline screenshots, trigger the
**Update Visual Snapshots** workflow from GitHub Actions (Actions → "Update Visual
Snapshots" → Run workflow → select branch). The workflow runs inside the same
Playwright container as CI, regenerates all PNGs, and commits them back to the branch.

Run `yarn test:e2e:update-snapshots` only inside the
`mcr.microsoft.com/playwright:v1.58.2-noble` container. The script refuses a normal host
run because local fonts and rendering differ from CI.

The workflow targets the `e2e/tests/visual/` directory and `e2e/tests/layout.spec.ts`.

## CI: sharding and combined report

The `playwright-e2e` workflow runs **7 parallel jobs**:

| Job                    | Browser  | Projects                               | Shard      |
| ---------------------- | -------- | -------------------------------------- | ---------- |
| chromium-shard-1, 2, 3 | Chromium | determinism, desktop, pixel-7, pixel-5 | 1/3 to 3/3 |
| webkit-shard-1, 2, 3   | WebKit   | tablet, iphone-15-pro-max, iphone-15   | 1/3 to 3/3 |
| league-shard-1         | Chromium | desktop, `@league` tests only          | 1/1        |

On a pull request, `pixel-5` and `iphone-15-pro-max` are left out. They run on `master` after the merge.

Each shard uploads a **blob report** artifact. After all shards complete, a
`merge-reports` job merges them into a single HTML report (`playwright-report-merged`
artifact, 14-day retention).

To download the merged report after a CI run: Actions run summary → Artifacts →
`playwright-report-merged`.

### 3D Broadcast specs

Specs named `broadcast.spec.ts` or `broadcast-*.spec.ts` belong to the `broadcast` project and
run in their own workflow, `playwright-3d`, because drawing 3D without a graphics card is slow.
It runs on pull requests that change the app or these specs, and is not a required check.
`broadcast.spec.ts` draws the full picture and runs on one of GitHub's Macs, which have graphics; on
a Mac of your own, set `E2E_MAC_GRAPHICS=1` to do the same.

```bash
npx playwright test --project=broadcast                            # all of them
npx playwright test --project=broadcast e2e/tests/broadcast.spec.ts
```

## Spec size guardrails

A lightweight CI check (`scripts/check-spec-sizes.mjs`) scans all `*.spec.ts` files
under `e2e/tests/` on every push:

- **Warn** (≥ 500 lines): printed to the log but does not fail CI.
- **Fail** (≥ 900 lines): fails the lint job.

If a spec approaches the warning threshold, split it into smaller feature-focused files
inside `e2e/tests/visual/` or a new subdirectory.

## Architecture

| Spec                                                | What it covers                                                                                       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `smoke.spec.ts`                                     | App loads, game starts, autoplay populates log                                                       |
| `determinism.spec.ts`                               | Same seed → identical play-by-play (desktop Chromium only)                                           |
| `save-load.spec.ts`                                 | Save, load, autoplay resumes after load, export roundtrip                                            |
| `import.spec.ts`                                    | Import save from fixture file and load                                                               |
| `modals.spec.ts`                                    | Exhibition Setup flow, Saves modal open/close, import form, delete                                   |
| `manager-mode.spec.ts`                              | Manager Mode toggle, strategy selector, decision panel action                                        |
| `notifications.spec.ts`                             | Notification permission + decision panel trigger (Chromium only)                                     |
| `responsive-smoke.spec.ts`                          | Layout visible and non-zero on all 6 viewport projects                                               |
| `custom-team-editor.spec.ts`                        | Team editor: guide, team page, player screens, keyboard dragging                                     |
| `custom-team-editor-mobile-and-regressions.spec.ts` | Mobile team editor regressions                                                                       |
| `manage-teams-and-custom-game-flow.spec.ts`         | Full Create/Edit/Delete team + start custom game                                                     |
| `import-export-teams.spec.ts`                       | Export all teams / per-team, import round-trip, legacy-file import, tamper detection, duplicate skip |
| `import-save-missing-teams.spec.ts`                 | Save import where the referenced custom teams are absent                                             |
| `stats.spec.ts`                                     | Live batting stats + play-by-play lines                                                              |
| `batting-stats.spec.ts`                             | Stat-budget regression                                                                               |
| `stat-budget.spec.ts`                               | Stat-budget smoke                                                                                    |
| `starting-pitcher-selection.spec.ts`                | Custom-game starting pitcher selector                                                                |
| `substitution.spec.ts`                              | Pinch hitter substitution flow                                                                       |
| `qa-regression.spec.ts`                             | Miscellaneous QA regression tests                                                                    |
| `visual/home-and-dialogs.visual.spec.ts`            | Home screen, Exhibition Setup page, Help modal                                                       |
| `visual/game-ui.visual.spec.ts`                     | Scoreboard, team tab bar, player stats panel, saves modal                                            |
| `visual/team-editor.visual.spec.ts`                 | Manage Teams, Create/Edit Team editors, pitcher selector                                             |
| `visual/manager-decision.visual.spec.ts`            | Manager decision panel, pinch hitter dropdown                                                        |
| `visual/teams-import-export.visual.spec.ts`         | Teams import/export UI snapshots                                                                     |

This table is a selective architecture index. The source of truth for active specs and project
routing is `e2e/tests/` plus `playwright.config.ts`.

### Fixtures (`e2e/fixtures/`)

Pre-crafted core save and team files for tests that need a specific state immediately. Other
fixtures cover career stats, metrics, full squads, handedness and QA regressions.

| Fixture                                    | State                                                                               |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| `sample-save.json`                         | Inning 2, Visitors vs Locals, custom-team bundle, no pending decision               |
| `pending-decision.json`                    | Inning 4, defensive_shift pending, custom-team bundle                               |
| `pending-decision-pinch-hitter.json`       | Inning 7, pinch_hitter pending with candidates                                      |
| `pending-decision-pinch-hitter-teams.json` | Inning 7, pinch_hitter pending with custom teams + player sigs                      |
| `mid-game-with-rbi.json`                   | Inning 5, Visitors vs Locals, 3–2 score with RBI entries and custom-team bundle     |
| `finished-game.json`                       | Completed game, FINAL banner                                                        |
| `legacy-teams-no-fingerprints.json`        | Pre-v2 teams export bundle (no player fingerprints) — used for migration regression |

Use `loadFixture(page, "filename.json")` to load a fixture in a test. The helper
navigates to `/`, opens the `/saves` page, imports the file, and waits for the game state
to restore — all in one call, typically under 15 s.

### Browser / viewport matrix

| Project             | Browser                    | Viewport | Runs                             |
| ------------------- | -------------------------- | -------- | -------------------------------- |
| `determinism`       | Desktop Chrome             | 1280×800 | `determinism.spec.ts` only       |
| `broadcast`         | Desktop Chrome             | 1280×800 | `broadcast*.spec.ts` (3D) only   |
| `desktop`           | Desktop Chrome             | 1280×800 | all except `determinism.spec.ts` |
| `tablet`            | WebKit (iPad gen 7)        | 820×1180 | all except `determinism.spec.ts` |
| `iphone-15-pro-max` | WebKit (iPhone 15 Pro Max) | 430×739  | all except `determinism.spec.ts` |
| `iphone-15`         | WebKit (iPhone 15)         | 393×659  | all except `determinism.spec.ts` |
| `pixel-7`           | Chromium (Pixel 7)         | 412×839  | all except `determinism.spec.ts` |
| `pixel-5`           | Chromium (Pixel 5)         | 393×727  | all except `determinism.spec.ts` |

The device projects also leave out the 3D specs, which set their own viewports. The
`testIgnore` and `grepInvert` lists in `playwright.config.ts` are authoritative because the
desktop, tablet, phone and browser-specific exclusions differ.

## Helpers (`e2e/utils/helpers*.ts`)

`helpers.ts` is a barrel. The implementations live in focused `helpers.core.ts`,
`helpers.saves.ts`, `helpers.teams.ts`, `helpers.broadcast.ts`, `helpers.network.ts` and
`helpers.voices.ts` files.

| Helper                                  | Purpose                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `resetAppState(page)`                   | Navigate to `/` and wait for DB to finish loading                         |
| `startGameViaPlayBall(page, opts?)`     | Configure seed/teams/managedTeam + click Play Ball                        |
| `waitForLogLines(page, count)`          | Poll until ≥ N play-by-play entries are visible                           |
| `captureGameSignature(page)`            | Read first 5 log entries as a deterministic fingerprint                   |
| `openSavesModal(page)`                  | Click Saves button and wait for modal                                     |
| `saveCurrentGame(page)`                 | Open modal and click Save                                                 |
| `loadFirstSave(page)`                   | Open modal and click first Load button                                    |
| `importSaveFromFixture(page, name)`     | Set fixture file on the file input                                        |
| `assertFieldAndLogVisible(page)`        | Assert field-view and scoreboard are visible with non-zero bounding boxes |
| `disableAnimations(page)`               | Inject CSS to zero all animation/transition durations                     |
| `computeTeamsSignature(page, payload)`  | Evaluate `fnv1a(TEAMS_EXPORT_KEY + JSON.stringify(payload))` in-browser   |
| `importTeamsFixture(page, fixtureName)` | Navigate to `/teams`, import file, wait for `import-teams-success`        |

### `data-testid` reference

All stable test selectors used across the suite:

**Home screen:** `home-screen`, `home-new-game-button`, `home-resume-current-game-button`, `home-load-saves-button`, `home-manage-teams-button`, `home-help-button`, `home-report-link`, `home-studio-link`

**Exhibition Setup page (`/exhibition/new`):** `exhibition-setup-page`, `new-game-back-home-button`, `new-game-custom-teams-tab`, `home-team-select`, `away-team-select`, `seed-input`, `play-ball-button`, `team-validation-error`, `starting-pitcher-select`, `save-limit-notice`, `save-limit-open-saves`

**Saves page (`/saves`):** `saves-page`, `saves-page-back-button`, `saves-list`, `saves-list-item`, `saves-page-empty`, `load-save-button`, `export-save-button`, `delete-save-button`, `import-save-file-input`, `import-error`, `slot-date`

**Help (`/help/`, a static site):** use roles and names, not test ids. In the game: `instructions-modal`, `instructions-frame` (use `page.frameLocator`), `instructions-close-button`; unknown pages: `help-not-found`

**Manage Teams (`/teams`, `/teams/new`, `/teams/:id/edit`):** `manage-teams-screen`, `manage-teams-back-button`, `manage-teams-create-button`, `custom-team-list`, `custom-team-list-item`, `team-logo`, `custom-team-edit-button`, `custom-team-delete-button`, `team-saved-message`, `team-saved-play-button`, `manage-teams-editor-shell`, `manage-teams-editor-back-button`, `export-all-teams-button`, `export-team-button`, `import-teams-file-input`, `import-teams-success`, `import-teams-error`, `teams-duplicate-banner`, `teams-duplicate-confirm-button`, `teams-duplicate-cancel-button`

**Custom Team Editor:** `custom-team-lineup-section`, `custom-team-bench-section`, `custom-team-pitchers-section`, `custom-team-name-input`, `custom-team-abbreviation-input`, `custom-team-city-input`, `custom-team-regenerate-defaults-button`, `custom-team-kept-draft`, `custom-team-start-over-button`, `custom-team-save-button`, `custom-team-cancel-button`, `custom-team-add-lineup-player-button`, `custom-team-add-bench-player-button`, `custom-team-add-pitcher-button`, `custom-team-player-position-select`, `custom-team-player-handedness-select`, `custom-team-player-place-select`, `custom-team-player-row`, `custom-team-player-number-input`, `custom-team-editor-error-summary`, `export-player-button`, `import-lineup-player-input`, `import-bench-player-input`, `import-pitchers-player-input`, `player-import-lineup-duplicate-banner`, `player-import-lineup-confirm-button`, `player-import-bench-duplicate-banner`, `player-import-bench-confirm-button`, `player-import-pitchers-duplicate-banner`, `player-import-pitchers-confirm-button`, `lineup-bench-dnd-container`, `team-step-name`, `team-step-look`, `team-step-players`, `custom-team-next-step`, `custom-team-previous-step`, `team-card-look`, `team-card-lineup`, `team-card-bench`, `team-card-pitchers`, `team-card-name`, `team-editor-back`, `team-stage`, `look-tab-colors`, `look-tab-jersey`, `look-tab-mascot`, `custom-team-fill-roster-button`, `custom-team-undo-generate-button`, `custom-team-lock-warning`, `custom-team-open-player` (one for each player), `custom-team-player-screen`, `custom-team-player-name-input`, `custom-team-position-taken`, `custom-team-swap-positions`, `custom-team-remove-player-button`, `custom-team-player-done`, `custom-team-add-another`, `team-editor-said` (what screen readers are told), `previous-player`, `next-player`, `locked-contact` and the other locked ratings, `team-colors-section`, `ct-color-main`, `ct-color-accent` (radio groups), `ct-color-main-custom`, `ct-color-accent-custom`, `custom-team-colors-reset`, `team-logo-section`, `mascot-picker-toggle`, `mascot-picker` (radio group), `mascot-from-name`, `logo-on-uniforms` (checkbox), `team-jersey-section`, `ct-jersey-front` and `ct-jersey-stripes` (radio groups), `jersey-reset`, `mascot-search`, `uniform-home`, `uniform-road`, `uniform-model`

**In-game controls:** `saves-button`, `saves-modal`, `saves-modal-close-button`, `save-game-button`, `import-save-textarea`, `import-save-button`, `back-to-home-button`

**Game view:** `new-game-dialog`, `scoreboard`, `field-view`, `play-by-play-log`, `play-lines`, `play-announcer`, `log-panel`, `game-details`, `manager-mode-toggle`, `manager-decision-panel`, `data-upgrade-failed`

## Common causes of flake and how the helpers avoid them

| Source of flake                     | Mitigation                                                                                                                                      |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Arbitrary `waitForTimeout`          | Use `waitForLogLines`, `.toBeVisible`, `.toPass` with explicit conditions                                                                       |
| Manager mode race with autoplay     | Select `managedTeam: "0"` in `configureNewGame` so `handleStart` enables manager mode directly — avoids localStorage being overridden on submit |
| Dynamic timestamps in screenshots   | Visual tests mask `[data-testid="slot-date"]`                                                                                                   |
| CSS animation jitter in screenshots | `disableAnimations(page)` zeroes all durations before snapshot                                                                                  |
| IndexedDB state bleed between tests | Each test gets a fresh Playwright `BrowserContext` (and thus a fresh IndexedDB)                                                                 |
| Seed-dependent non-determinism      | All tests use fixed seeds; `captureGameSignature` reads `data-log-index` 0–4 (the oldest stable entries)                                        |

## Skipped test debt

All previously skipped tests have been enabled.

**Intentional browser-conditional skips** (not skip debt — these are permanent by design):

- Tests in `notifications.spec.ts` skip when `browserName !== "chromium"` — the Notification
  API is unreliable in headless WebKit and not supported on iOS. The tests run successfully on
  Chromium projects (`desktop`, `pixel-7`, `pixel-5`) and are cleanly reported as skipped on
  WebKit projects (`tablet`, `iphone-15-pro-max`, `iphone-15`).

**Previously skipped test now enabled:**

- **`manager decision panel appears and action can be taken`** (was in `manager-mode.spec.ts`) —
  unskipped by selecting a managed team (`managedTeam: "0"`) in the Exhibition Setup config.
  `handleStart` in `GameInner` calls `setManagerMode(true)` when a team is managed, so manager
  mode is active from the very first pitch. The previous approach (pre-setting `managerMode` in
  localStorage) was unreliable because `handleStart` explicitly overrides manager mode based on
  the dialog selection. `test.setTimeout(150_000)` was added to accommodate the 120 s decision
  panel wait without hitting the 90 s global limit.
