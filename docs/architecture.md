# Architecture Reference

> Part of the Ballgame reference docs. See the [docs index](README.md) or [`.github/copilot-instructions.md`](../.github/copilot-instructions.md) (Copilot-specific).

## The parts and how they fit

```mermaid
flowchart TB
  subgraph app["The app (src/)"]
    sim["The earlier engine<br/>features/gameplay/context"]
    classic["Classic view"]
    three["3D Broadcast (beta)<br/>packages/broadcast"]
    teamEditor["Team editor<br/>features/customTeams"]
    league["League Mode<br/>features/league, features/leagues"]
    db[("RxDB<br/>src/storage")]
    store["Saved games of the new engine<br/>features/engineGames"]
  end
  engine["@blipit/engine<br/>packages/engine"]
  rules["@blipit/league<br/>packages/league"]
  scene["@blipit/scene3d<br/>packages/scene3d"]
  sim -- "games saved on it" --> classic
  sim -- "play events" --> three
  sim -- "saves, stats" --> db
  league -- "plays skipped games" --> engine
  league --> db
  league --> rules
  engine -- "every new game" --> classic
  engine -- "every new game" --> three
  engine -- "saves" --> store
  three -- "play scripts" --> scene
  teamEditor -- "uniform preview" --> scene
  scene --> rules
  store -.-> db
```

- **Every new game, watched or skipped, in Classic or 3D, runs on [`packages/engine`](#the-engine-plugged-in).** The engine in `src/features/gameplay/context/` remains for older saves and load fallback. Parts of this page that name files in that folder describe the earlier engine.
- **3D Broadcast is a second view of the same game.** It never decides a result. See [3D Broadcast](#3d-broadcast-beta).
- **`packages/engine` holds the rules and the players' decisions,** and knows nothing of the app. See [Packages](#packages).

## Packages

The repository is a Yarn workspace. `packages/*` holds code that runs without the app, and [Turborepo](https://turborepo.com) runs each package's checks: `yarn packages:typecheck` runs only package type-checks, `yarn packages:test` runs only package tests, and `yarn packages:check` runs both. `yarn packages:test:coverage` runs package coverage when needed. CI narrows package runs with `--filter=@blipit/...` for only the packages a pull request changes and those that use them ([which checks run when](e2e-testing.md#ci)).

Each package describes itself, and its README is the place for details:

| Package                                                | What it is                                                                                  | More                                                                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@blipit/broadcast`](../packages/broadcast/README.md) | Broadcast presentation: timeline scripts, director, announcers, stadium audio, UI overlays  | [Broadcast architecture](broadcast/architecture.md), [regressions](broadcast/regressions.md)                                                |
| [`@blipit/engine`](../packages/engine/README.md)       | One game, pitch by pitch. Players decide and move, and the result follows                   | [A pitch](../packages/engine/docs/pitch.md), [a play](../packages/engine/docs/play.md), [who decides](../packages/engine/docs/decisions.md) |
| [`@blipit/league`](../packages/league/README.md)       | The rules between games: teams, stats and seasons. The app uses it                          | [Seasons](../packages/league/docs/seasons.md), [teams and stats](../packages/league/docs/teams-and-stats.md)                                |
| [`@blipit/scene3d`](../packages/scene3d/README.md)     | Draws 3D Broadcast: players, movements, ballpark and cameras. Knows no rules and no screens |                                                                                                                                             |
| [`@blipit/testing`](../packages/testing/README.md)     | Shared Vitest setup modules used by root app tests and package tests                        |                                                                                                                                             |

None of them imports from the app, which ESLint enforces. The engine and the league also use no database, page or clock, and keep an order between their folders. `@blipit/engine` plays every new game: how the app plugs it in is [below](#the-engine-plugged-in), and where its games are stored is in [persistence](rxdb-persistence.md#games-on-the-new-engine).

**A new package needs a README,** which `yarn lint` checks. [CONTRIBUTING.md](../CONTRIBUTING.md#package-docs) says what goes in it.

## 3D Broadcast (beta)

3D Broadcast (`packages/broadcast/src/`, drawn by [`packages/scene3d`](../packages/scene3d/README.md)) shows a game like a TV broadcast. It is in beta and opt-in: the `gameView` setting starts as `"classic"`, and the player switches on the setup screen or during a game. [broadcast/architecture.md](broadcast/architecture.md) covers how it is built. Where it meets the rest of the app:

- **It reads, and never decides.** `playEvents.ts` turns each change of `State` into typed facts, using no random numbers. 3D acts those out. Seeds, saves and results are the same in both views.
- **Two states, one game.** `PresentationProvider` (`context/presentation.tsx`) holds back what the page shows until the play has been seen, so nothing gives it away. Saving, career stats and league results run in `GameInner`, above the provider, so they see the real state. Code below the provider that needs it uses `useAuthoritativeGameContext`. In Classic there is nothing to wait for.
- **It holds the next pitch.** Auto-play waits until everything simulated has been shown (`usePresentationGate`).
- **It loads only when asked for.** `BroadcastGate` downloads it on first use, so Classic games never fetch three.js. (The team editor's uniform preview fetches it when opened.) If it can't load or crashes, the game goes on in Classic. The service worker leaves it out of the first install and keeps it after that.

## Route Architecture (Stage 4A)

The app uses **React Router v7** (`react-router` package — not `react-router-dom`) with the data router API (`createBrowserRouter` + `RouterProvider`) defined in `src/router.tsx`. `AppShell` keeps one [shared header](identity.md#shared-components) and an `<Outlet context={outletContext} />`. It owns audio settings, home music and resume availability. During play, Saves and Help register the live dialogs with the header. Opening a header panel temporarily pauses play. `Game` lives at the `/game` route as a real route element (`GamePage`) that mounts on entry and unmounts on navigation away. League games have their own route, described below.

| Route                                                      | Component                         | Notes                                                                                                              |
| ---------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/`                                                        | `HomeScreen`                      | League and exhibition actions, games in progress, shortcuts and footer                                             |
| `/exhibition/new`                                          | `ExhibitionSetupPage`             | Primary new-game entry point; defaults to Custom Teams tab                                                         |
| `/game`                                                    | `GamePage`                        | Mounts on entry, unmounts on navigate-away; state persisted to RxDB on unmount                                     |
| `/game/league/:seasonGameId`                               | `LeagueGamePage`                  | One league game; see [League games](#league-games)                                                                 |
| `/teams`                                                   | `ManageTeamsScreen`               | Custom team list                                                                                                   |
| `/teams/new`                                               | `ManageTeamsScreen` (create view) | URL-routed editor; browser-back returns to list                                                                    |
| `/teams/:id/edit`                                          | `ManageTeamsScreen` (edit view)   | Loader redirects to `/teams` if team ID missing; shows loading/not-found states on deep-link                       |
| `/saves`                                                   | `SavesPage`                       | Standalone saves list; navigates to `/game` only after a save is loaded                                            |
| `/leagues`                                                 | `LeaguesHubPage`                  | Active and past seasons                                                                                            |
| `/leagues/new`                                             | `LeagueSetupWizard`               | Creates a season                                                                                                   |
| `/leagues/:seasonId`                                       | `SeasonHomePage`                  | Standings and advancing the season; `/schedule` and `/teams/:seasonTeamId` below it                                |
| `/leagues/:seasonId/teams/:seasonTeamId/players/:playerId` | `SeasonPlayerPage`                | A league player's stats, this season first. Link with `seasonPlayerPath` (`features/leagues/utils/leaguePaths.ts`) |
| `/stats`, `/stats/:teamId`                                 | `CareerStatsPage`                 | Career stats; one player at `/stats/players/:playerId` or `/stats/:teamId/players/:playerId`                       |
| `/credits`, `/contact`                                     | `CreditsPage`, `ContactPage`      | Credits for work by others; bug reports and messages                                                               |
| `/help/…`                                                  | static pages from `help-site/`    | How to Play. Not part of the app: see [The help site](#the-help-site)                                              |

### League games

`LeagueGamePage` gives each league game an address. The address only says which game: `loadLeagueGame` (`features/leagues/utils/leagueGame.ts`) reads from the season whether it can be played.

- The season pages open it with `{ choice: "manage" | "watch" }` in `location.state`, which starts the game. Each choice is followed once (`LeagueGamePage/followedChoices.ts`), so a reload continues the game instead.
- Without a choice, the game that was left continues if it is this one (`features/leagues/storage/keptLeagueGame.ts`). Otherwise the page asks, so a bookmark never starts a game.
- A game that is finished, on a later day, in a season that ended, or not on this device is never played. The page says why.
- `/game` with nothing to start hands over to the league page when a league game was played last.
- The page tells the buttons inside the game where they lead through `GamePlaceProvider` (`features/gameplay/context/gamePlace.ts`). A save loaded there opens at `/game`.
- Code that asks "is a game on this page?" uses `isGamePath` (`shared/utils/gamePath.ts`), never `pathname === "/game"`.

The schedule offers Watch and Simulate, plus Play for the managed team, for each unfinished game of the current day. Simulate plays only that game (`simulateGame`), and settling its result moves the day or ends the season when it was the last one. A game that was left partway is only simulated after a question, as on the season page (`features/leagues/utils/leftGames.ts`).

A finished game has a box score at `/leagues/:seasonId/games/:seasonGameId` (`SeasonGamePage`), opened from the schedule and from a team's results. `features/leagues/storage/gameBreakdown.ts` is the only place that knows where its parts are saved. Older games have fewer parts, and the page names what is missing instead of filling it in. The winning and losing pitcher aren't saved: `features/leagues/utils/pitchersOfRecord.ts` works them out from the line score and the pitchers' outs and runs.

**AppShellOutletContext** — all navigation callbacks and session state passed through outlet context to child routes:

- `onStartGame(setup: ExhibitionGameSetup)` — navigates to `/game` with `pendingGameSetup` in `location.state`
- `onLoadSave(slot: SaveDoc)` — navigates to `/game` with `pendingLoadSave` in `location.state`
- `onGameSessionStarted()` — called by `GamePage` once a session is active (gates "Resume Current Game" button)
- `onSaveDeleted()` — called by `SavesPage`; takes "Resume Current Game" away when the deleted save was the game to go on with
- `hasActiveSession` — `true` while there is a game to go back to: one that was started or loaded on this page, or, after a reload, the one `/game` would continue (`hasGameToResume` in `features/gameplay/utils/gameToResume.ts`)

---

## Auto-play

Auto-play is implemented in `src/features/gameplay/hooks/useAutoPlayScheduler.ts`:

> **Note:** The game is always auto-play unless paused. There is **no step-by-step pitch mode**. The scheduler runs continuously, in Classic at the selected speed and in 3D at that view's own pace. It only pauses when: (a) the user presses the pause button, (b) a Manager Mode decision is pending, (c) the tab or app is in the background (`useAway`; Picture-in-Picture and radio can keep it going), (d) 3D Broadcast is still showing the last play or holding the game, (e) the help, or Decision Tuning on a phone, is open, or (f) `GamePage` unmounts.

- Speech-gated `setTimeout` scheduler (`tick`) that calls `handlePitch()`. Receives `inning` and `atBat` as direct values for proper React dependency tracking.
- **Who talks in Classic** — `useClassicBooth` loads the recorded announcers (`packages/broadcast/src/booth/classic`) once a game is on and the announcer's volume is up. They say all there is to say about a play in one go; `setBoothTalking` makes `isSpeechPending()` true until the last word, so the next pitch waits, 20 seconds at most. If the list of recordings can't be had, the Web Speech voice in `utils/tts.ts` calls that whole game. The two never mix.
- **Route-aware pause** — `GamePage` unmounts when the user navigates away from `/game`, which cancels the scheduler's cleanup function. No `isRouteActive` flag needed — the component lifecycle handles it.
- Manager Mode pausing — when `pendingDecision` is set, the scheduler returns early and restarts once the decision resolves.
- All settings are persisted in `localStorage` (`speed`, `announcementVolume`, `alertVolume`, `managerMode`, `strategy`, `managedTeam`, `managerDecisionValues`, `gameView`) and restored on page load.

**Persistence split:**

| What                                                               | Where                                                       |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| Game save state + events                                           | RxDB (`saves` + `events` collections via `useRxdbGameSync`) |
| UI preferences (speed, volume, managerMode, strategy, managedTeam) | `localStorage`                                              |

---

## Manager Mode & Decision System

- **Batting decisions** (`detectDecision` from `src/features/gameplay/context/reducer.ts`) — evaluated before each pitch in `usePitchDispatch` for the team at bat. Returns one of: `steal`, `bunt`, `count30`, `count02`, `pinch_hitter`, or `null`.
- **Fielding decisions** — the intentional walk (`ibb`, from `detectFieldingDecision` in `src/features/gameplay/context/fieldingDecision.ts`) and the `defensive_shift` belong to the team in the field. Each side's decisions go to that side's manager: a prompt for the human, `makeAiTacticalDecision` for an unmanaged team.
- `ibb_or_steal` is never offered (the two choices belong to opposing managers). The kind remains for saves that may hold it.
- `DecisionPanel/index.tsx` renders the panel, plays a chime, shows a browser notification via service worker, and runs a 10-second countdown bar.

### The engine plugged in

`packages/engine` plays every new game, on the same screens. Skipped league games too (`engineAdapter/headless.ts`). The earlier engine plays one that the new engine can't be loaded for or can't finish. The parts:

- `context/newEngine.ts` is the bridge and type boundary to the engine adapter. `withNewEngine` wraps the earlier engine's reducer and hands every action of a new-engine game to that adapter.
- `engineAdapter/` is imported dynamically as `@feat/gameplay/engineAdapter` by `Game/index.tsx`. It translates actions into orders and answers, and shows the engine's game as the screens' `State`, play-by-play lines and play events. The service worker keeps that chunk for offline play.
- `engineAdapter/lineups.ts` gives the engine the nine fielders it needs when a roster has gaps or two players at one position.
- `engineAdapter/teams.ts` makes a small, bounded power/speed tradeoff from rostered players' height and weight when building the team sheet. Each measurement works independently; a missing weight is estimated from height, and a player without a look stays neutral. The saved engine setup contains the adjusted ratings, so changing a roster later cannot change a game already in progress; no extra random draws are made. New games made from older teams with generated heights can differ from earlier versions.
- Every pitch it throws has a speed. The last entry of `State.atBatPitches` carries it as `reading`, with the kind of pitch, and `readingText()` puts it in words ("94 mph Fastball"). `LineScore` and the 3D score box show it. The earlier engine throws nothing at any speed, so its pitches have no `reading`: never make one up.
- `useIsNewEngineGame()` tells whether such a game is on screen. It is stored in its own collections; see [Games on the new engine](rxdb-persistence.md#games-on-the-new-engine).
- The earlier engine still finishes games saved on it, and steps in when the new one can't be loaded or can't play the teams.

Opening any page of the app (not the help) with `?engine=new` adds a "Last pitch" card to games in that browser: what the batter saw, how they swung and what came of it (`components/PitchNoteCard`). `?engine=today` takes it away again.

### `managerModeAllowed` semantics

`GameInner` holds `leagueTeam` state: the side the season gives the player in a league game, `null` when that game is only watched, and `undefined` in every other game. `managerModeAllowed` (`leagueTeam !== null`) gates the manager-mode toggle in `GameControls`. The rule is:

| Game type                       | `managedTeam`    | `seasonGameId` | `managerModeAllowed` |
| ------------------------------- | ---------------- | -------------- | -------------------- |
| Exhibition (any matchup mode)   | `null` or `0\|1` | `undefined`    | **always `true`**    |
| League — managed game           | `0\|1`           | set            | **`true`**           |
| League — spectator / watch game | `null`           | set            | **`false`**          |

Formula applied in all four paths in `GameInner` (fresh start, auto-restore, load save, modal-load):

```ts
setLeagueTeam(seasonGameId == null ? undefined : managedTeam);
```

In a league game, `leagueTeam` wins over the `managedTeam` in `localStorage` (`useGameControls`), and the team menu gives way to the team's name. `LeagueGamePage` asks the season which side it is (`playersSide`) each time it starts or continues a game, so nothing that was stored can hand the player the other team.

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

`src/sw.ts` is a **module service worker** registered at `/sw.js` with `{ type: "module" }`. It uses `self.__WB_MANIFEST` (the precache list injected at build time by `vite-plugin-pwa`'s `injectManifest` strategy), serves those files from the cache, and listens for `notificationclick` events, posting `{ type: 'NOTIFICATION_ACTION', action, payload }` to the page.

**3D Broadcast** files are not in that list, because they are large and optional. The worker keeps them once they have been used, the recordings in Classic too: code and announcer recordings cache-first; models, other sounds and the list of recordings network-first.

**Logging**: imports `createLogger` from `@shared/utils/logger` and creates its own `log` singleton, tagged `SW`.

**Service worker must NOT initialize or use RxDB** — RxDB is window-only.

---

## Shared Logger (`src/shared/utils/logger.ts`)

- **`appLog`** — singleton for the main-app context. Import this directly; do not call `createLogger("app")` again.
- **SW logger** — `sw.ts` creates its own: `const log = createLogger("SW")`.

## The help site

`/help/` is a separate [Starlight](https://starlight.astro.build) site in `help-site/`, built before the app and copied into it. The game's `?` button frames the same pages, so that the game isn't left. [help-site/README.md](../help-site/README.md) covers writing pages, how they behave inside a game, music, and offline use.
