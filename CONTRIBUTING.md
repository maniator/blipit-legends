# Contributing to Ballgame

Thanks for your interest in contributing! This guide covers everything you need to get started.

> **Note:** `.github/copilot-instructions.md` is a Copilot/AI-agent-specific index. This file (`CONTRIBUTING.md`) is the human contribution guide.

---

## Project overview

**Ballgame** is a self-playing baseball simulator — a React/TypeScript PWA that auto-plays a full 9-inning game pitch by pitch, with optional Manager Mode for strategic decisions. It runs entirely in the browser with no backend.

---

## Prerequisites

- **Node 24.x** (see `.nvmrc`)
- **Yarn Berry v4** (`corepack enable` or install via npm)

---

## Install, run, and build

```bash
# Install dependencies
yarn

# Start the dev server (http://localhost:5173)
yarn dev

# Production build → dist/
yarn build
```

---

## Validation

Run all of the following before opening a PR. CI enforces each step that your changes call for ([which ones](docs/e2e-testing.md#ci)):

```bash
# Lint workflow (lint.yml)
yarn lint                          # ESLint — zero errors/warnings required
yarn format:check                  # Prettier format check
yarn typecheck:e2e                 # Type-check Playwright E2E suite
node scripts/check-spec-sizes.mjs  # Enforce per-spec file size limits

# CI workflow (ci.yml)
yarn test:coverage  # Vitest with coverage (lines/functions/statements ≥ 90%, branches ≥ 80%)
yarn packages:typecheck # Turborepo package type-checks only (packages/*)
yarn packages:test      # Turborepo package tests only (packages/*)
yarn packages:check # Type-check and test packages/ (the new engine, the league rules, 3D)
yarn packages:test:coverage # Optional package coverage pass when package-level coverage output is needed
yarn build          # TypeScript compile + Vite bundle

# E2E workflow (playwright-e2e.yml)
yarn test:e2e       # Playwright E2E tests across 8 projects
```

Run `yarn lint:fix && yarn format` to auto-fix import order and Prettier issues before checking lint.

---

## Code organization

The app uses a **feature-first** layout:

```
src/
  features/          ← domain code (gameplay, saves, careerStats, customTeams, …)
  shared/            ← utilities used by 2+ unrelated features
  storage/           ← DB wiring, shared types, file I/O utilities
packages/
  broadcast/         ← broadcast presentation: timeline, director, booth, audio, overlays
  engine/            ← the game engine; plays every new game
  league/            ← the rules between games: teams, stats and seasons
  scene3d/           ← draws 3D: players, movements, ballpark and cameras
  testing/           ← shared test setup modules used by Vitest configs
```

See [`docs/repo-layout.md`](docs/repo-layout.md) for the full directory tree and path aliases.

### Package docs

Every package in `packages/` has its own README, and `yarn lint` fails without one. **A change to a package updates its README and docs in the same pull request.** The same goes for `help-site/`. The README covers:

- what the package is for, and how it fits with the rest
- what it must not do
- how to use its public functions, with a short example that runs
- how to run its tests

What needs more room, such as how a rule is worked out, goes into a `docs/` folder in the package. Describe the package there and link to it from `docs/`, instead of telling the same thing twice.

---

## Docs map

| Doc                                                                                                                                                                                  | When to read it                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| [`docs/style-guide.md`](docs/style-guide.md)                                                                                                                                         | Before adding or changing any UI element, color, font size, or button variant                                             |
| [`docs/architecture.md`](docs/architecture.md)                                                                                                                                       | For how the parts fit together, and before touching routes, auto-play, Manager Mode, packages, or the notification system |
| [`docs/rxdb-persistence.md`](docs/rxdb-persistence.md)                                                                                                                               | Before changing any RxDB schema, collection, or persistence logic                                                         |
| [`docs/e2e-testing.md`](docs/e2e-testing.md)                                                                                                                                         | Before writing or changing E2E tests, fixtures, or visual snapshots                                                       |
| [`packages/engine`](packages/engine/README.md), [`packages/league`](packages/league/README.md), [`packages/scene3d`](packages/scene3d/README.md), [`help-site`](help-site/README.md) | Before changing or using that part                                                                                        |
| [`docs/repo-layout.md`](docs/repo-layout.md)                                                                                                                                         | For a full directory tour and path aliases                                                                                |

---

## Versioning

The game has one version, `major.minor.patch`, in `package.json`. Everything else reads it from there: `/version.json`, analytics events, exported saves. The packages in `packages/` are private and keep their own.

**Where a change goes.** A merge to `master` shows up on `staging.blipit.net`, which has its own saves. Players on `blipit.net` get only releases.

**To try a branch before it is merged**, add the `preview` label to its pull request. The Preview workflow then has Vercel build it, and builds it again on every push while the label stays; a comment on the pull request has the link, and so does its "Preview" status. Without the label, Vercel builds only `master` and `production` (`git.deploymentEnabled` in `vercel.json`), because every build costs money. A pull request from a fork gets no preview.

**Every pull request that changes what players get** adds a note in `.changes/` with a level and a line for players, and leaves the version alone. [.changes/README.md](.changes/README.md) shows how, and `yarn release:check` tells whether one is missing.

**To release** what is on `master`:

1. Try it on staging.
2. On a new branch from `master`, run `yarn release`. It takes any number of notes, so one release can hold several batches. It raises the version by the highest level among the waiting notes, moves their lines into `CHANGELOG.md` and deletes them. For a milestone, name the version: `yarn release 2.0.0`.
3. Read the new lines and put the three that matter most to players first, because the update notice shows only those. Name the branch `release/<version>`, commit and open the pull request. Nothing else goes into it.
4. Merge it. The Release workflow tags the commit `v<version>`, publishes the GitHub release, puts it live and waits until `blipit.net/version.json` says so. If that run turns red, `blipit.net` may still have the old release.

Have one release open at a time. If a pull request with a note is merged before it, merge `master` into the release and run `yarn release` again: it adds the new lines to the same release. Once the release is merged, the workflow refuses to put it live while a note is waiting; the way out is the same, on a new `release/` branch.

Don't revert a release pull request, since its number is used. Revert the change that caused the trouble and release that.

**To release a single fix** while `master` holds work that isn't ready:

1. Start a branch `release/<version>` from the tag that is live, bring in the fix and its note, and run `yarn release`. It takes a number after the newest release, even when an older one was put back.
2. Open a pull request to `master`, and wait for its checks.
3. Run the Release workflow on that branch (Actions, Release, "Run workflow"). It goes live without the rest.
4. Merge the pull request, so that `master` has the fix, the version and the changelog too. If the fix was on `master` already, delete its note there in the same pull request, or players read it twice. The workflow sees the tag and changes nothing. The next release is refused until this is merged, because it would take the fix away again.

**To put an older release back**, run the Release workflow with its tag, such as `v1.2.0`. Don't when a release since then changed how saves are stored (a schema `version` in `src/storage`): older code can't open newer saves. Release a fix instead.

A released number is never used again. Open and installed copies of the game stay on an old release for days, so compare analytics by `version`, never by date.

---

## Pull request guidelines

- **Small, focused PRs.** One concern per PR — easier to review and revert.
- **No duplication.** Before building anything, check whether the logic or UI already exists. If it does, import it rather than re-implementing it.
- **UI changes** — consult [`docs/style-guide.md`](docs/style-guide.md) before introducing any new color, font size, or component shape.
- **Persistence/schema changes** — read [`docs/rxdb-persistence.md`](docs/rxdb-persistence.md) before touching any RxDB schema. Every schema change must bump `version` and include a migration strategy.
- **E2E changes** — read [`docs/e2e-testing.md`](docs/e2e-testing.md). Visual snapshot baselines must be regenerated inside the CI Docker container — do not commit locally generated snapshots.
- **All validation steps must pass** (see above) before requesting review.
- **American English** in all user-facing copy, comments, and docs.

---

## Code style

- ESLint v9 (flat config) + Prettier v3 enforce style automatically. Run `yarn lint:fix && yarn format` before committing.
- Import order is enforced by `eslint-plugin-simple-import-sort`.
- Target file length: ≤ 200 lines (≤ 100 lines ideal). Split larger files.
- Seeded randomness: in `src/`, all `random()` calls go through `src/shared/utils/rng.ts`. `packages/engine` has its own `draw()`. Never call `Math.random()` in simulation code.

---

## Further reading

- [docs/](docs/) — full documentation index
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
