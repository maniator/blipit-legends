# Architecture Reference

> Part of the Ballgame reference docs. See the [docs index](README.md) or [`.github/copilot-instructions.md`](../.github/copilot-instructions.md) (Copilot-specific).

## Route Architecture (Stage 4A)

The app uses **React Router v7** (`react-router` package — not `react-router-dom`) with the data router API (`createBrowserRouter` + `RouterProvider`) defined in `src/router.tsx`. `AppShell` is a **pure layout component** that renders only `<Outlet context={outletContext} />` — it does NOT mount the game persistently. `Game` lives at the `/game` route as a real route element (`GamePage`) that mounts on entry and unmounts on navigation away. League games have their own route, described below.

| Route                                                      | Component                         | Notes                                                                                                              |
| ---------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/`                                                        | `HomeScreen`                      | New Game, Load Saved Game, Manage Teams, Help buttons                                                              |
| `/exhibition/new`                                          | `ExhibitionSetupPage`             | Primary new-game entry point; defaults to Custom Teams tab                                                         |
| `/game`                                                    | `GamePage`                        | Mounts on entry, unmounts on navigate-away; state persisted to RxDB on unmount                                     |
| `/game/league/:seasonGameId`                               | `LeagueGamePage`                  | One league game; see [League games](#league-games)                                                                 |
| `/leagues/:seasonId/teams/:seasonTeamId/players/:playerId` | `SeasonPlayerPage`                | A league player's stats, this season first. Link with `seasonPlayerPath` (`features/leagues/utils/leaguePaths.ts`) |
| `/teams`                                                   | `ManageTeamsScreen`               | Custom team list                                                                                                   |
| `/teams/new`                                               | `ManageTeamsScreen` (create view) | URL-routed editor; browser-back returns to list                                                                    |
| `/teams/:id/edit`                                          | `ManageTeamsScreen` (edit view)   | Loader redirects to `/teams` if team ID missing; shows loading/not-found states on deep-link                       |
| `/saves`                                                   | `SavesPage`                       | Standalone saves list; navigates to `/game` only after a save is loaded                                            |
| `/help/…`                                                  | static pages from `help-site/`    | How to Play. Not part of the app: see [The help site](#the-help-site)                                              |

### League games

`LeagueGamePage` gives each league game an address. The address only says which game: `loadLeagueGame` (`features/leagues/utils/leagueGame.ts`) reads from the season whether it can be played.

- The season pages open it with `{ choice: "manage" | "watch" }` in `location.state`, which starts the game. Each choice is followed once (`LeagueGamePage/followedChoices.ts`), so a reload continues the game instead.
- Without a choice, the game that was left continues if it is this one (`features/leagues/storage/keptLeagueGame.ts`). Otherwise the page asks, so a bookmark never starts a game.
- A game that is finished, on a later day, in a season that ended, or not on this device is never played. The page says why.
- `/game` with nothing to start hands over to the league page when a league game was played last.
- The page tells the buttons inside the game where they lead through `GamePlaceProvider` (`features/gameplay/context/gamePlace.ts`). A save loaded there opens at `/game`.
- Code that asks "is a game on this page?" uses `isGamePath` (`shared/utils/gamePath.ts`), never `pathname === "/game"`.

**AppShellOutletContext** — all navigation callbacks and session state passed through outlet context to child routes:

- `onStartGame(setup: ExhibitionGameSetup)` — navigates to `/game` with `pendingGameSetup` in `location.state`
- `onLoadSave(slot: SaveDoc)` — navigates to `/game` with `pendingLoadSave` in `location.state`
- `onGameSessionStarted()` — called by `GamePage` once a session is active (gates "Resume Current Game" button)
- `hasActiveSession` — `true` once a real game session has started or been loaded

---

Auto-play is implemented in `src/features/gameplay/hooks/useAutoPlayScheduler.ts`:

> **Note:** The game is always auto-play unless paused. There is **no step-by-step pitch mode**. The scheduler runs continuously at the selected speed and only pauses when: (a) the user presses the pause button, (b) a Manager Mode decision is pending, or (c) `GamePage` unmounts.

- Speech-gated `setTimeout` scheduler (`tick`) that calls `handlePitch()`. Receives `inning` and `atBat` as direct values for proper React dependency tracking.
- **Route-aware pause** — `GamePage` unmounts when the user navigates away from `/game`, which cancels the scheduler's cleanup function. No `isRouteActive` flag needed — the component lifecycle handles it.
- Manager Mode pausing — when `pendingDecision` is set, the scheduler returns early and restarts once the decision resolves.
- All settings are persisted in `localStorage` (`speed`, `announcementVolume`, `alertVolume`, `managerMode`, `strategy`, `managedTeam`) and restored on page load.

**Persistence split:**

| What                                                               | Where                                                       |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| Game save state + events                                           | RxDB (`saves` + `events` collections via `useRxdbGameSync`) |
| UI preferences (speed, volume, managerMode, strategy, managedTeam) | `localStorage` (scalars only)                               |

---

## Manager Mode & Decision System

- **Batting decisions** (`detectDecision` from `src/features/gameplay/context/reducer.ts`) — evaluated before each pitch in `usePitchDispatch` for the team at bat. Returns one of: `steal`, `bunt`, `count30`, `count02`, `pinch_hitter`, or `null`.
- **Fielding decisions** — the intentional walk (`ibb`, from `detectFieldingDecision` in `src/features/gameplay/context/fieldingDecision.ts`) and the `defensive_shift` belong to the team in the field. Each side's decisions go to that side's manager: a prompt for the human, `makeAiTacticalDecision` for an unmanaged team.
- `ibb_or_steal` is never offered (the two choices belong to opposing managers). The kind remains for saves that may hold it.
- `DecisionPanel/index.tsx` renders the panel, plays a chime, shows a browser notification via service worker, and runs a 10-second countdown bar.

### The new engine, behind a hidden switch

`packages/engine` is the engine that will replace today's. With `_newEngine` set to `1` in localStorage, exhibition games are played by it, on the same screens:

- `context/newEngine.ts` is where the app plugs it in. Besides that the app only asks `engineAdapter/switch.ts` whether it is on, and loads `engineAdapter/` when it is. `withNewEngine` wraps today's reducer and hands every action of such a game to the engine's side. It imports types only.
- `engineAdapter/` is that side: it translates actions into orders and answers, and shows the engine's game as today's `State`, play-by-play lines and play events. `Game/index.tsx` loads it when the switch is on, and the build keeps it in `assets/new-engine/`, out of the first install.
- `useIsNewEngineGame()` tells whether such a game is on screen. Nothing of it is stored yet.

### `managerModeAllowed` semantics

`GameInner` holds `managerModeAllowed: boolean` state that gates the manager-mode toggle in `GameControls`. The rule is:

| Game type                       | `managedTeam`    | `seasonGameId` | `managerModeAllowed` |
| ------------------------------- | ---------------- | -------------- | -------------------- |
| Exhibition (any matchup mode)   | `null` or `0\|1` | `undefined`    | **always `true`**    |
| League — managed game           | `0\|1`           | set            | **`true`**           |
| League — spectator / watch game | `null`           | set            | **`false`**          |

Formula applied in all four paths in `GameInner` (fresh start, auto-restore, load save, modal-load):

```ts
setManagerModeAllowed(seasonGameId == null || managedTeam !== null);
```

**Do NOT change this to `managedTeam !== null` alone** — that would hide the manager-mode toggle for all exhibition games (regression introduced in PR #260 and fixed in the same branch).

### Handedness/Platoon Methodology

- Matchups are resolved from batter/pitcher handedness buckets (`R_R`, `R_L`, `L_R`, `L_L`, `S_R`, `S_L`) in `src/features/gameplay/context/handednessMatchup.ts`.
- Switch hitters use an opposite-side batting profile (`S_R` behaves like `L_R`; `S_L` behaves like `R_L`).
- Outcome multipliers are intentionally modest and affect swing, whiff, walk/called-strike, and hard-contact rates without overpowering core player mods.
- Calibration target is directionally MLB-like platoon behavior rather than exact season replication:
  - Same-side buckets slightly favor the pitcher (more whiffs/called strikes, fewer walks/hard contact).
  - Opposite-side buckets slightly favor the batter (fewer whiffs/called strikes, more walks/hard contact).
- Prompt deltas (`promptDeltaPct`) are informational UI values for manager decisions and AI tie-breakers, not direct stat percentages.

---

## Balls in play (`src/features/gameplay/context/ballInPlay/`)

A ball in play is decided by a pure model, then applied to the game:

1. `handleBallInPlay` draws one number from the game's random sequence and calls it `playSeed`.
2. `buildPlayInput` reads the batter, runners, fielders, weather and situation out of `State`.
3. `resolveBallInPlay` works out the launch, the flight, who gets to the ball, any error, the throws and where every runner ends up. It returns one `PlayResult`.
4. `applyPlay` writes that result into `State`. It draws no random numbers.

Rules for changing it:

- New rolls come from a new named stream (`rng("dive:SS")`), so they never disturb other rolls or the rest of the game.
- Use only `+ - * /` and `Math.sqrt` for physics (`playMath.ts`). Other `Math` functions can differ between browsers, and a seed must play the same game everywhere. A test enforces this.
- What a player chooses to do goes in `policy.ts`. Whether it works is physics.
- A change that makes a seed play out differently bumps `RULES_VERSION` in `initialState.ts`.
- After tuning, run `BALANCE_GAMES=1000 yarn test src/test/calibration/ballInPlayRates.test.ts`. It prints every rate and checks the bands.

`State.lastBattedBall` describes the latest ball in play for anything that shows it. `State.errorLog` holds every error, and `State.weather` the game's temperature and wind.

## Notification System (Service Worker)

`src/sw.ts` is a **module service worker** registered at `/sw.js` with `{ type: "module" }`. It uses `self.__WB_MANIFEST` (the precache list injected at build time by `vite-plugin-pwa`'s `injectManifest` strategy), implements network-first + cache fallback, and listens for `notificationclick` events, posting `{ type: 'NOTIFICATION_ACTION', action, payload }` to the page.

**Logging**: imports `createLogger` from `@shared/utils/logger` and creates its own `log` singleton tagged with a version derived from the manifest content hashes.

**Service worker must NOT initialize or use RxDB** — RxDB is window-only.

---

## Shared Logger (`src/shared/utils/logger.ts`)

- **`appLog`** — singleton for the main-app context. Import this directly; do not call `createLogger("app")` again.
- **SW logger** — `sw.ts` creates its own: `const log = createLogger(\`SW ${version.slice(0, 8)}\`)`where`version`is derived from`self.\_\_WB_MANIFEST` content hashes.

## The help site

`/help/` is a separate [Starlight](https://starlight.astro.build) site in `help-site/`: plain HTML pages written in Markdown (`help-site/src/content/docs/`), with a side menu and a built-in search.

- **Build:** `yarn build` runs `yarn build:help` first, which writes `public/help/` (not in Git) and checks every link between the pages and into the app. Vite then copies it into `dist/`.
- **Writing:** `yarn dev:help` shows edits as you save. To see the help inside the app with `yarn dev`, run `yarn build:help` first. Where practical, numbers that the game decides are imported from its code, as in `saves.mdx`.
- **Look:** the colors come from `src/shared/theme.ts`, through `help-site/src/components/Head.astro`.
- **In a game:** the `?` button (`InstructionsModal`) frames the same pages, because leaving `/game` would unmount the game. It opens on the question being asked, if there is one (`helpAddress.ts`). The game and the countdown wait meanwhile. `help-site/src/scripts/inGame.ts` keeps help links inside the frame, opens `/contact`, `/credits`, `/teams` and `/stats` in a new tab so the game stays, turns links that could start a second game into plain text, and passes Escape on.
- **Offline:** the app's service worker saves the pages and their search index with everything else.
- **Other addresses:** the app only sees `/help/x` without its final slash, which `HelpFallbackPage` passes on, and pages that don't exist.
