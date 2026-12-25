# ⚾ Ballgame

A self-playing, talking baseball simulator that runs entirely in your browser. Watch a full 9-inning game unfold pitch by pitch, on a classic scoreboard or in a 3D ballpark, or jump in as the Manager and call the shots yourself.

**[▶ Play it live](https://blipit.net/)**

> **Install as an app** — open [blipit.net](https://blipit.net/) on Android or desktop Chrome, tap the browser menu, and choose **"Add to Home Screen"** (or "Install app") to get a native-feeling PWA with its own icon.

---

## Screenshots

### Home screen

| Desktop                                                     | Mobile                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------- |
| ![Home screen — desktop](docs/screenshots/home-desktop.png) | ![Home screen — mobile](docs/screenshots/home-mobile.png) |

### League Mode — season hub (standings)

| Desktop                                                          | Mobile                                                         |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| ![League hub — desktop](docs/screenshots/league-hub-desktop.png) | ![League hub — mobile](docs/screenshots/league-hub-mobile.png) |

### League Mode — schedule

| Desktop                                                                    | Mobile                                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![League schedule — desktop](docs/screenshots/league-schedule-desktop.png) | ![League schedule — mobile](docs/screenshots/league-schedule-mobile.png) |

### Exhibition Setup page

| Desktop                                                            | Mobile                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![New Game setup — desktop](docs/screenshots/new-game-desktop.png) | ![New Game setup — mobile](docs/screenshots/new-game-mobile.png) |

### In-game view

| Desktop                                                    | Mobile                                                   |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| ![In-game — desktop](docs/screenshots/in-game-desktop.png) | ![In-game — mobile](docs/screenshots/in-game-mobile.png) |

### Manager Mode decision panel

| Desktop                                                                                                                   | Mobile                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| ![Manager Mode decision panel — desktop](https://github.com/user-attachments/assets/b05ae75e-7c32-46fc-a4ef-8f85d794ff83) | ![Manager Mode decision panel — mobile](https://github.com/user-attachments/assets/31eda8a1-c1cb-4c5d-b029-dbaf9f09463e) |

### How to play

| Desktop                                                            | Mobile                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![How to play — desktop](docs/screenshots/how-to-play-desktop.png) | ![How to play — mobile](docs/screenshots/how-to-play-mobile.png) |

### Saves

| Desktop                                                | Mobile                                               |
| ------------------------------------------------------ | ---------------------------------------------------- |
| ![Saves — desktop](docs/screenshots/saves-desktop.png) | ![Saves — mobile](docs/screenshots/saves-mobile.png) |

### Career Stats

| Desktop                                                              | Mobile                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Career Stats — desktop](docs/screenshots/career-stats-desktop.png) | ![Career Stats — mobile](docs/screenshots/career-stats-mobile.png) |

### Manage Teams

| Desktop                                                              | Mobile                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Manage Teams — desktop](docs/screenshots/manage-teams-desktop.png) | ![Manage Teams — mobile](docs/screenshots/manage-teams-mobile.png) |

### Team Editor — Name step

| Desktop                                                            | Mobile                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![Team Editor — desktop](docs/screenshots/team-editor-desktop.png) | ![Team Editor — mobile](docs/screenshots/team-editor-mobile.png) |

---

## Features

- **Installable PWA** — add to your Android or desktop home screen for a native app experience with its own icon.
- **3D Broadcast (beta)** — watch the same game like a TV broadcast, in a 3D ballpark with a crowd, replays and announcers. See [3D Broadcast](#3d-broadcast-beta).
- **League Mode** — create a season with 8 teams and 14, 28 or 42 games each, or 16 teams in two leagues of two divisions with 60 games each, and full standings tracking. Choose All autogen, Mixed, or Hand-pick team mode. Four autogen themes: Classic (city + animal), Sci-fi (planet + role), Whimsical (food + verb-er), or Mix. Use the parity slider to control how evenly matched teams are. Manage one team or just watch, and advance the season day by day. Games you skip are really played, with the same rules as the ones you watch, and are fully deterministic from the master seed.
- **Auto-play** — the game plays itself at Slow, Normal, Fast or Instant speed. (3D Broadcast has its own speeds.) Pause and resume whenever you like.
- **Play-by-play announcements** — in the Classic view, two recorded announcers call the pitches, hits and outs, and talk about the big ones. Without the recordings, for example offline, the browser's own voice (Web Speech API) calls the whole game instead. 3D Broadcast has two announcers.
- **Live scoreboard** — line score with per-inning runs, hits, balls/strikes/outs indicator, and an EXTRA INNINGS banner when the game goes deep.
- **Live batting stats panel** — AB, H, HR, RBI, AVG, OBP, and SLG for every batter in both lineups, updated in real time.
- **Realistic game logic** — four pitch types (fastball, curveball, slider, changeup), ground-ball double plays, walk-off wins, extra-inning tiebreak runners, and a home-team "no need to bat" rule.
- **Pre-game player customisation** — before the first pitch:
  - Create custom teams with names, rosters, and per-player stat settings.
  - Drag-and-drop batting order reordering.
  - Per-player stat settings for Contact, Power, Speed, and pitching attributes.
- **Custom team builder** — create, edit, and save your own teams with full roster management:
  - New teams use a three-step guide: Name, Look and Players.
  - Saved teams use card navigation, with a focused player screen for every hitter or pitcher.
  - Lineup (9 players), bench (substitutes), and pitchers — all sections support **drag-and-drop reordering**.
  - Drag a lineup player onto the bench (or vice versa) to swap them between sections without copy-paste.
  - Per-player contact/power/speed/velocity/control/movement stats with cap enforcement.
  - Fill the rest of a roster without replacing players you created yourself.
  - Rename the team, its city or any player. Main player ratings stay fixed after a team is saved.
  - Player screens show the player in 3D when available, or a drawn uniform on devices that cannot render 3D.
  - Export any team or individual player to a portable signed JSON file; import files back on any device.
  - Duplicate player detection on import — shows a confirmation prompt before overwriting.
  - FNV-1a content fingerprints on every player and team for identity tracking across imports.
- **Seeded randomness** — every autoplay game is fully deterministic from its seed and team/roster configuration. In Manager Mode, manager decisions are also required to reproduce the same outcome exactly.
- **Manager Mode** — pick a team and a strategy (Balanced / Aggressive / Patient / Contact / Power) and make real decisions at key moments:
  - Steal attempt
  - Sacrifice bunt
  - Intentional walk while your team is in the field (7th inning+, close game, 2 outs)
  - Pinch-hitter (7th inning+, runner on 2nd or 3rd, &lt; 2 outs)
  - Defensive shift (off until you turn it on in Decision Tuning)
  - Count-based swing/take choices
  - Pitching changes, pinch hitters and pinch runners from the Substitution panel
- **Browser notifications** — optional notifications remind you of a Manager decision that is waiting when you leave the tab, or that comes up while you watch in Picture-in-Picture or listen to the radio announcers.
- **Pauses when you leave** — the game stops while its tab or app is in the background and goes on when you come back. Picture-in-Picture keeps it playing, and so do the radio announcers unless they use the device's own voice. Chrome and Edge on a computer can open Picture-in-Picture by themselves.
- **10-second auto-skip** — decisions auto-skip with a countdown bar if you don't act in time.
- **Career Stats** — a dedicated stats page tracking every team's win/loss record, run differential, batting leaders (HR, AVG, RBI), and pitching leaders (ERA, SV, K) across all completed games. Drill into any player for a full career batting and pitching breakdown.
- **RxDB persistence** — game saves and events, custom teams, career stats, league seasons and engine games are stored locally in IndexedDB via [RxDB](https://rxdb.info). No server required. Auto-save resumes your last game on reload.
- **Save management** — a dedicated saves page for naming and managing game slots, loading previous games, exporting saves as JSON for backup/sharing, and importing from a file.
- **Volume controls** — independent sliders and mute buttons for voice announcements and alert chimes.

### 3D Broadcast (beta)

3D Broadcast is another way to watch, not another game: the same simulation decides every play, and 3D shows it. It is in beta, so expect a few visual errors on the field.

- **Turn it on** under **How do you want to watch?** on the New Game screen, or with the switch at any time during a game. Classic is the default.
- **Watch your way:** on TV, on the radio (which needs no 3D picture), or from a seat you pick in the stands.
- **Announcers:** two voices, in a television or a radio style, with optional captions.
- **Cameras and replays:** an automatic director, fixed cameras, a free view, and replays.
- **Manager Mode** asks the same questions as in Classic, on top of the picture.
- **Downloads only when you use it,** and then works offline. The 3D picture needs a browser with WebGL 2.

How to use it is in the [in-app help](https://blipit.net/help/3d-broadcast/). How it is built is in [docs/broadcast/architecture.md](docs/broadcast/architecture.md).

---

## Getting started

**Requirements:** Node 24.x, Yarn Berry v4.

```bash
# Install dependencies
yarn

# Start the dev server (http://localhost:5173)
yarn dev

# Run unit tests
yarn test

# Run E2E tests (builds app first, then runs Playwright)
yarn test:e2e

# Update visual regression snapshots
yarn test:e2e:update-snapshots

# Type-check only the workspace packages in packages/
yarn packages:typecheck

# Test only the workspace packages in packages/
yarn packages:test

# Type-check and test the packages in packages/
yarn packages:check

# Production build → dist/
yarn build
```

### What's in the repository

| Path                                                 | What it is                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/`                                               | App screens, adapters, 3D Broadcast and persistence                          |
| [`packages/broadcast`](packages/broadcast/README.md) | `@blipit/broadcast`, broadcast timeline, director, audio, booth and UI       |
| [`packages/engine`](packages/engine/README.md)       | `@blipit/engine`, the engine for every new watched or skipped game           |
| [`packages/league`](packages/league/README.md)       | `@blipit/league`, the rules between games: teams, stats and seasons          |
| [`packages/scene3d`](packages/scene3d/README.md)     | `@blipit/scene3d`, players, motion, ballpark, cameras and uniform previews   |
| [`packages/testing`](packages/testing/README.md)     | `@blipit/testing`, shared test setup modules for app and package Vitest runs |
| [`help-site/`](help-site/README.md)                  | The help pages at `/help/`                                                   |
| `e2e/`                                               | Playwright browser tests                                                     |
| `docs/`                                              | Reference docs, starting with [docs/architecture.md](docs/architecture.md)   |

---

## Testing

### Unit tests (Vitest)

Co-located next to their source files. Run with:

```bash
yarn test               # one-shot
yarn test:coverage      # with coverage report (90 % lines/functions/statements, 80 % branches)
yarn packages:typecheck # type-check packages/ through Turborepo
yarn packages:test      # test packages/ through Turborepo
yarn packages:check     # type-check and test packages/ through Turborepo
yarn packages:test:coverage # run package coverage checks when you need package-level coverage output
```

### E2E tests (Playwright)

End-to-end tests live in `e2e/` and cover the highest-risk user flows across
**8 normal browser / device projects**: a dedicated `determinism` project (desktop
Chromium), `broadcast` (the 3D specs, desktop Chromium), plus `desktop`, `tablet`,
`iphone-15-pro-max`, `iphone-15`, `pixel-7`, and `pixel-5`.
Two opt-in projects add `screenshots` and `record-database`.

```bash
yarn test:e2e                       # build + run all E2E tests headlessly
yarn test:e2e:ui                    # open Playwright UI for interactive debugging
yarn test:e2e:update-snapshots      # regenerate visual regression baselines
```

| Spec                                        | What it covers                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `smoke.spec.ts`                             | App loads, Exhibition Setup page opens, Play Ball starts autoplay                            |
| `determinism.spec.ts`                       | Same seed (via seed input field) → identical play-by-play (uses isolated IndexedDB contexts) |
| `save-load.spec.ts`                         | Save game, load game, autoplay resumes after load                                            |
| `import.spec.ts`                            | Import fixture JSON, save appears in list with Load button                                   |
| `responsive-smoke.spec.ts`                  | Scoreboard + field + log visible & non-zero sized on all viewports                           |
| `visual/*.visual.spec.ts`                   | Pixel-diff snapshots: Exhibition Setup, in-game UI, saves, team editor, decision panel       |
| `manager-mode.spec.ts`                      | Manager Mode toggle + strategy selector visible after game starts                            |
| `custom-team-editor.spec.ts`                | Three-step create flow, card-based edit flow, drag-and-drop, player screens and validation   |
| `manage-teams-and-custom-game-flow.spec.ts` | Full Create/Edit/Delete team + start custom game                                             |
| `import-export-teams.spec.ts`               | Export/import round-trip, legacy file import, tamper detection, dedup skip                   |
| `substitution.spec.ts`                      | Pinch hitter substitution flow                                                               |
| `league.spec.ts`                            | League setup and season flow                                                                 |
| `broadcast*.spec.ts`                        | 3D Broadcast: full games, Manager Mode, offline use, announcers (`broadcast` project only)   |

These are the main ones. The full set is in [`e2e/tests/`](e2e/tests).

**Key implementation notes:**

- `data-testid` attributes on all critical elements enable stable locators.
- Each play-by-play log entry has a hidden `data-log-index` attribute (`0` = oldest event), used by `captureGameSignature` to build a stable determinism signature that does not shift as autoplay prepends new entries.
- The webServer is `vite preview` (production build), not `yarn dev`, to avoid the RxDB dev-mode plugin hanging in headless Chromium.
- Seeds are set via the seed input field on the New Game form, which calls `reinitSeed(seedStr)` on submit. E2E tests use the seed input field via `configureNewGame(page, { seed: "..." })`.

## UI Style Guide

The visual design of Ballgame follows a strict dark-theme system documented in **[`docs/style-guide.md`](docs/style-guide.md)**.  
Consult it before adding or changing any UI element — it covers:

- **Color palette** — every background, border, text, accent, and status color with hex values
- **Typography** — font families, the full type scale, weights, and letter-spacing rules
- **Breakpoints** — `mobile ≤ 768px`, `tablet 769–1023px`, `desktop ≥ 1024px` via `mq.*` helpers
- **Buttons** — primary (green), secondary (blue outline), game-controls variants, CTA, action, back, and icon buttons
- **Form elements** — text inputs, selects, radios, checkboxes, labels, sliders, and file inputs
- **Modals & dialogs** — chrome, titles, close buttons, backdrops, and mobile full-screen behavior
- **Cards & panels** — save cards, summary stat cells, leader cards, substitution panel, decision panel
- **Tables** — stats tables, line score table, BSO indicator row
- **Status & feedback** — validation errors, empty states, banners, loading states

---

## Tech stack

| Layer        | Technology                                       |
| ------------ | ------------------------------------------------ |
| Framework    | React 19 (hooks)                                 |
| Language     | TypeScript 5                                     |
| Styling      | styled-components v6 + SASS                      |
| Bundler      | Vite v7                                          |
| Unit testing | Vitest + Testing Library                         |
| E2E testing  | Playwright (8 normal projects + opt-in projects) |
| 3D           | three.js on WebGL 2                              |
| Speech       | Web Speech API, recorded clips                   |
| Audio        | Web Audio API                                    |
| Randomness   | Seeded PRNG (mulberry32)                         |
| Local DB     | RxDB v17 (IndexedDB via Dexie)                   |
| Drag & Drop  | @dnd-kit                                         |
| PWA          | Web App Manifest + Service Worker                |
| Packages     | Yarn workspaces + Turborepo                      |
| Help site    | Astro Starlight                                  |
| Deployment   | Vercel                                           |

---

## Contributing

See **[CONTRIBUTING.md](CONTRIBUTING.md)** for setup instructions, validation steps, PR guidelines, and where to read more.

Quick links:

- [docs/](docs/) — full documentation index
- [docs/style-guide.md](docs/style-guide.md) — UI style guide (consult before any visual change)
- [docs/architecture.md](docs/architecture.md) — how the parts fit together, routes, auto-play and Manager Mode
- [docs/broadcast/architecture.md](docs/broadcast/architecture.md) — how 3D Broadcast is built
- [docs/rxdb-persistence.md](docs/rxdb-persistence.md) — persistence layer and schema migration rules
- [docs/e2e-testing.md](docs/e2e-testing.md) — Playwright E2E setup and visual snapshot workflow

---

## License

GPL-3.0-or-later © [Naftali Lubin](https://github.com/maniator)
