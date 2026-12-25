# Repository Layout & Path Aliases

> Part of the Ballgame reference docs. See the [docs index](README.md) or [`.github/copilot-instructions.md`](../.github/copilot-instructions.md) (Copilot-specific).

## Repository Layout

A file in `src/` that only passes on names from `@blipit/league` is an old import path, kept while
open pull requests still use it. Change the rule in the package, and import from `@blipit/league` in
new code. Its [README](../packages/league/README.md) has the rules it keeps to.

```
/
├── .github/                        # GitHub config (copilot-instructions.md, ISSUE_TEMPLATE/, workflows/)
├── .yarn/                          # Yarn releases
├── .yarnrc.yml                     # Yarn Berry config (nodeLinker: node-modules)
├── .gitignore
├── .nvmrc                          # Node version: 24
├── .prettierrc                     # Prettier config (double quotes, trailing commas, printWidth 100)
├── eslint.config.mjs               # ESLint flat config (TS + React + import-sort + Prettier + e2e overrides)
├── tsconfig.json                   # TypeScript config with path aliases (jsx: react-jsx)
├── vite.config.ts                  # Vite + Vitest config: React plugin, path aliases, vite-plugin-pwa, test section
├── playwright.config.ts            # Playwright E2E config: 8 normal projects + opt-in screenshots and database-recording projects
├── package.json                    # Scripts, dependencies, Husky/Commitizen config
├── yarn.lock
├── scripts/                        # Build and check scripts; broadcast/ makes the sounds and voices of 3D and films it
├── vercel.json                     # Vercel SPA routing + outputDirectory + SW headers (version 2)
├── packages/                       # Parts that run without the app, checked by `yarn packages:typecheck`, `yarn packages:test`, `yarn packages:check` (`yarn packages:test:coverage` when needed)
│   ├── broadcast/                  # @blipit/broadcast: broadcast timeline, director, announcers, stadium audio and overlays
│   ├── engine/                     # @blipit/engine: one game, pitch by pitch
│   ├── league/                     # @blipit/league: the rules between games. No database, page or clock. New IDs are handed in
│   │   └── src/
│   │       ├── teams/              # Making and checking teams and players, stat caps, fingerprints
│   │       ├── stats/              # Pitching lines, saves and holds, career totals, leaders
│   │       ├── seasons/            # Schedule, standings, rest, starters, what a season is worth so far
│   │       └── base/               # Hash and seeded numbers
│   ├── scene3d/                    # @blipit/scene3d: 3D players, movements, ballpark and cameras, with their models and the scripts that build them
│   └── testing/                    # @blipit/testing: shared Vitest setup modules
├── help-site/                      # The help at /help/: a Starlight site in Markdown, built into public/help/
├── public/                         # Static assets copied verbatim to dist/ by Vite (no hashing)
│   ├── manifest.webmanifest        # What an installed app is called, its icons and splash color
│   ├── broadcast/                  # 3D Broadcast sounds and recorded announcers (models: packages/scene3d/public); sources in docs/broadcast/assets.md
│   ├── share.png                   # Picture shown with a shared link, 1200×630
│   └── images/                     # PNGs are drawn from scripts/brand/ by `yarn brand:icons`
│       ├── logo.svg                # Home screen logo
│       ├── logo-mark.svg, logo-mark-white.svg  # The mark alone, for 3D replays
│       ├── favicon.svg, favicon-32.png
│       ├── icon-192.png, icon-512.png    # Installed app
│       ├── icon-maskable-512.png   # Installed app on Android, which cuts its own shape
│       ├── icon-monochrome-512.png # Android's one-color themed icons
│       ├── apple-touch-icon.png    # iPhone and iPad home screen, 180×180
│       └── notification-badge.png  # Android's status bar
├── dist/                           # Build output (gitignored)
├── e2e/                            # Playwright E2E tests
│   ├── fixtures/
│   │   ├── sample-save.json        # FNV-1a signed save fixture for import tests
│   │   ├── pending-decision.json   # Inning 4 bottom, defensive_shift pending, managerMode on
│   │   ├── pending-decision-pinch-hitter.json  # Inning 7 top, pinch_hitter pending
│   │   ├── pending-decision-pinch-hitter-teams.json  # Same as above but with custom teams + player sigs
│   │   ├── mid-game-with-rbi.json  # Inning 5 top, 3-2 score, playLog has RBI entries
│   │   ├── finished-game.json      # Completed game with FINAL banner
│   │   └── legacy-teams-no-fingerprints.json  # Pre-v2 teams export bundle (no player fingerprints)
│   ├── tests/
│   │   ├── smoke.spec.ts           # App loads, Play Ball starts game, autoplay progresses
│   │   ├── determinism.spec.ts     # Same seed → same play-by-play (desktop-only project, two fresh IndexedDB contexts)
│   │   ├── save-load.spec.ts       # Save game, load game, autoplay resumes
│   │   ├── device-full.spec.ts     # Writes that fail as on a full disk: the note, "Free up space", saving again
│   │   ├── import.spec.ts          # Import fixture, save visible in list
│   │   ├── routing.spec.ts         # Route transitions: Home→/exhibition/new, /saves, /help, /teams/:id/edit (desktop-only)
│   │   ├── home.spec.ts            # Home screen buttons + resume-current-game flow
│   │   ├── modals.spec.ts          # In-game Saves modal + InstructionsModal smoke
│   │   ├── responsive-smoke.spec.ts # Scoreboard/field/log visible & non-zero on all viewports
│   │   ├── layout.spec.ts          # Layout pixel-diff snapshots
│   │   ├── manage-teams-and-custom-game-flow.spec.ts  # Full Create/Edit/Delete team + start custom game
│   │   ├── custom-team-editor.spec.ts  # Team editor: guide, team page, player screens, keyboard dragging
│   │   ├── custom-team-editor-mobile-and-regressions.spec.ts  # Mobile team editor regressions
│   │   ├── import-export-teams.spec.ts  # Custom teams export/import round-trips, legacy file import, tamper detection
│   │   ├── import-save-missing-teams.spec.ts  # Save import with missing team data
│   │   ├── stats.spec.ts           # Live batting stats + play-by-play lines
│   │   ├── batting-stats.spec.ts   # Stat-budget regression
│   │   ├── stat-budget.spec.ts     # Stat-budget smoke
│   │   ├── starting-pitcher-selection.spec.ts  # Custom-game starting pitcher selector
│   │   ├── manager-mode.spec.ts    # Manager Mode toggle + strategy selector
│   │   ├── notifications.spec.ts   # Browser notification permission + service worker message
│   │   ├── substitution.spec.ts    # Pinch hitter substitution flow
│   │   ├── qa-regression.spec.ts   # Miscellaneous QA regression tests
│   │   └── visual/                 # Pixel-diff snapshots per page (baselines per project)
│   └── utils/
│       ├── helpers.ts              # Barrel export of the focused helper modules below
│       ├── helpers.core.ts         # App reset, navigation, determinism, waiting and screenshots
│       ├── helpers.saves.ts        # Save-page import/export/load helpers
│       ├── helpers.teams.ts        # Team editor and team import/export helpers
│       └── helpers.broadcast.ts    # 3D Broadcast, picture and clock helpers
└── src/
    ├── index.html                  # HTML entry point for Vite (script has type="module", image hrefs are absolute /…)
    ├── index.scss                  # Global styles + mobile media queries
    ├── index.tsx                   # React entry: initSeed, registers /sw.js, createRoot
    ├── router.tsx                  # createBrowserRouter + RouterProvider; defines the full route tree; see docs/architecture.md
    ├── sw.ts                       # Service worker: uses self.__WB_MANIFEST (injected by vite-plugin-pwa), caches bundles, handles notificationclick
    ├── storage/                    # Shared persistence infra (DB wiring + thin re-exports; no feature logic)
    │   ├── db.ts                   # Lazy-singleton BallgameDb; adds all collections via schemas imported from features/;
    │   │                           #   exports getDb(), _createTestDb()
    │   ├── deviceSpace.ts          # Which writes failed because the device is full; see docs/rxdb-persistence.md
    │   ├── hash.ts                 # fnv1a(str): string — FNV-1a 32-bit hash, 8 hex chars (lives in @blipit/league)
    │   ├── generateId.ts           # nanoid-based ID generators: generateTeamId(), generatePlayerId(), generateSaveId(), generateSeed()
    │   ├── saveIO.ts               # formatSaveDate, downloadJson, readFileAsText, saveFilename,
    │   │                           #   teamsFilename, playerFilename, slugify (internal)
    │   └── types.ts                # Central re-export hub — feature-owned types live in their feature's
    │                               #   storage/types.ts; all @storage/types imports remain valid through re-exports
    ├── features/                   # Feature-first domain code (preferred destination for new code)
    │   ├── engineGames/storage/    # Saved games of the new engine; see docs/rxdb-persistence.md
    │   ├── (no broadcast folder)   # 3D Broadcast code moved to packages/broadcast/src; this tree keeps route-level app integration
    │   ├── teamLogos/              # Every team's logo, drawn from its name, id and colors
    │   │   ├── art/                # The drawings: mascots/ and capLetters/. Load through useLogoArt, or drawUniformLogos.ts and drawFieldLogo.ts for 3D
    │   │   ├── chestLogo.ts        # The logo on the front of a jersey, in 3D and in the flat drawings
    │   │   ├── components/TeamLogo/  # The one component that shows a logo
    │   │   └── hooks/              # useLogoArt, useSavedTeams
    │   ├── contact/pages/ContactPage/  # /contact route
    │   ├── league/                 # League rules and storage, no pages
    │   │   ├── autogen/            # Generated teams
    │   │   ├── ruleset/            # Pitcher fatigue constants
    │   │   ├── schedule/           # generateSchedule
    │   │   ├── sim/                # Playing skipped games, rotation, pitcher rest
    │   │   ├── storage/            # leagueStore and the season schemas
    │   │   └── utils/              # Standings, settling a season, season lock and names
    │   ├── leagues/                # /leagues routes and /game/league/:seasonGameId
    │   │   ├── components/  context/  hooks/  storage/  utils/
    │   │   ├── pages/              # LeaguesHubPage, LeagueSetupWizard, SeasonHomePage, SeasonSchedulePage, SeasonTeamPage, LeagueGamePage
    │   │   └── wizard/             # State and checks of the setup wizard
    │   ├── space/                  # What the player sees when the device is full: notice, "Free up space", storage_full event
    │   ├── exhibition/             # /exhibition/new route — New Game setup
    │   │   ├── pages/ExhibitionSetupPage/
    │   │   │   ├── index.tsx           # Full-page Exhibition Setup — primary New Game entry point (/exhibition/new)
    │   │   │   │                       #   Defaults to Custom Teams tab; uses useExhibitionSetup hook
    │   │   │   ├── styles.ts           # Styled components for the exhibition setup page
    │   │   │   └── useExhibitionSetup.ts  # Hook: team selection, custom team logic, starter pitcher, form submit
    │   │   ├── components/StarterPitcherSelector/
    │   │   │   └── index.tsx       # Dropdown for managed-team starting pitcher — independently testable
    │   │   ├── components/CustomTeamMatchup/
    │   │   │   └── index.tsx       # Custom team matchup selector (home/away + managed-team tabs)
    │   │   └── styles.ts           # Shared styled components for exhibition (CustomTeamMatchup tab styles)
    │   ├── recording/              # Asks to record the screen, and records; see docs/analytics.md
    │   ├── help/                   # In-game help window (the help itself is in help-site/)
    │   │   ├── helpAddress.ts          # Addresses and the close message shared with help-site/
    │   │   ├── pages/HelpFallbackPage/ # /help addresses that are not a help page
    │   │   └── components/InstructionsModal/
    │   │       ├── index.tsx           # "?" button and the window that frames /help/
    │   │       └── styles.ts           # Styled components for modal; HelpButton re-exported from GameControls/styles
    │   ├── saves/                  # /saves route + save persistence
    │   │   ├── pages/SavesPage/
    │   │   │   ├── index.tsx           # Saves page at /saves
    │   │   │   └── styles.ts           # Styled components for saves page
    │   │   ├── components/SavesModal/
    │   │   │   ├── index.tsx           # Save management overlay: list, create, load, delete, export, import
    │   │   │   ├── styles.ts           # Styled components for saves modal
    │   │   │   └── useSavesModal.ts    # Hook: calls useSaveStore for all save CRUD operations
    │   │   ├── components/SaveLimitNotice/  # Warns before a new game replaces the oldest save
    │   │   ├── components/SaveSlotList/
    │   │   │   ├── index.tsx           # Save row list UI + Load/Export/Delete buttons
    │   │   │   └── styles.ts           # Styled components for save slot list
    │   │   ├── hooks/
    │   │   │   ├── useImportSave.ts    # Save import from file or paste (used by SavesModal + SavesPage)
    │   │   │   ├── useRxdbGameSync.ts  # Drains actionBufferRef → appendEvents on pitchKey advance
    │   │   │   ├── useSaveSlotActions.ts  # Stable callbacks: handleLoad, handleExport, handleDelete
    │   │   │   └── useSaveStore.ts     # useLiveRxQuery wrapper for reactive saves list + stable write callbacks
    │   │   └── storage/
    │   │       ├── saveStore.ts        # SaveStore singleton + makeSaveStore() factory
    │   │       ├── schemaV1.ts         # saves (v0) + events (v0) schemas
    │   │       └── types.ts            # SaveDoc, EventDoc, GameSaveSetup, RxdbExportedSave, GameLocationState, …
    │   ├── careerStats/            # /stats + /players/:key routes
    │   │   ├── pages/CareerStatsPage/
    │   │   │   └── index.tsx           # A team's record by league and season, leaders, tables
    │   │   ├── pages/PlayerCareerPage/
    │   │   │   └── index.tsx           # A player's card and game log (PlayerRecordView, shared with the league's player page)
    │   │   ├── components/
    │   │   │   ├── CareerCard/            # The back of a player's baseball card
    │   │   │   ├── SeasonTable/           # A team's record in every season
    │   │   │   └── GamesPicker.tsx        # Picks the games that the numbers are of (?games=)
    │   │   ├── hooks/
    │   │   │   └── useGameHistorySync.ts  # Writes completed game stats to RxDB on game-over
    │   │   ├── storage/
    │   │   │   ├── careerGames.ts         # Which games a team played, and what each was for
    │   │   │   ├── gameHistoryStore.ts    # GameHistoryStore singleton — career batting/pitching aggregates
    │   │   │   ├── schemaV1.ts           # completedGames, batterGameStats, pitcherGameStats schemas (v0)
    │   │   │   └── types.ts              # GameDoc, PlayerGameStatDoc, TeamCareerSummary, …
    │   │   ├── utils/
    │   │   │   ├── gameChoices.ts              # Splits a career by league, season, playoffs, exhibitions
    │   │   │   ├── buildGameStatRows.ts        # Stat rows from a finished game
    │   │   │   └── computePitcherGameStats.ts  # Old import path for @blipit/league
    │   │   └── styles.ts               # Shared styled components for career stats pages
    │   ├── customTeams/            # /teams + /teams/:id/edit routes — team builder
    │   │   ├── pages/ManageTeamsScreen/
    │   │   │   ├── index.tsx           # Route-aware screen: list view at /teams, editor at /teams/:id/edit and /teams/new
    │   │   │   ├── TeamListItem.tsx    # Single team row (edit/delete/export buttons, and Fill to 26)
    │   │   │   └── styles.ts           # Styled components for manage teams screen
    │   │   ├── components/CustomTeamEditor/
    │   │   │   ├── index.tsx           # A guide to make a team, a page to change it, and who has focus
    │   │   │   ├── useEditorPlace.ts   # Which part and which player is open, from the address (?part=&player=)
    │   │   │   ├── useTeamDraft.ts     # What was typed and not saved yet, kept for the tab
    │   │   │   ├── teamChanges.ts      # What changed on a saved team, and what stops it from being saved
    │   │   │   ├── TeamStage.tsx       # The 3D picture, or a drawing where 3D can't run
    │   │   │   ├── TeamCards.tsx       # A saved team's page: the way to each part
    │   │   │   ├── LookPart.tsx        # Colors, jersey and mascot
    │   │   │   ├── RosterSections.tsx  # Lineup, bench and pitchers, with drag-and-drop
    │   │   │   │                       #   Lineup + bench share one DndContext; pitchers have their own DndContext
    │   │   │   ├── PlayerRow.tsx       # One line for each player: the handle moves them, a tap opens them
    │   │   │   ├── PlayerScreen.tsx    # Everything about one player
    │   │   │   ├── FillRoster.tsx      # A whole random team, or only the open spots
    │   │   │   ├── PlayerIndex.tsx     # Player list state and position summaries
    │   │   │   ├── StepNav.tsx         # Name, Look and Players steps for a new team
    │   │   │   ├── PlayerStatFields.tsx    # Core-rating controls plus Fielding and Stamina; saved core ratings are locked
    │   │   │   ├── editorState.ts      # EditorState, EditorAction, editorReducer, validateEditorState
    │   │   │   │                       #   TRANSFER_PLAYER: { fromSection, toSection, playerId, toIndex }
    │   │   │   ├── playerConstants.ts  # DEFAULT_LINEUP_POSITIONS, BATTER_POSITION_OPTIONS, PITCHER_POSITION_OPTIONS
    │   │   │   ├── useEditorDragHandlers.ts # Reordering and lineup/bench transfer handlers
    │   │   │   ├── useKeptMascot.ts     # Keeps an eligible mascot when a team is renamed
    │   │   │   ├── usePlayerLooks.ts    # Saved and generated player appearances
    │   │   │   ├── statBudget.ts       # Old re-export; budgets and helpers live in @blipit/league
    │   │   │   └── styles.ts           # Styled components; includes ImportPlayerBtn, PlayerDuplicateBanner
    │   │   ├── adapters/
    │   │   │   └── customTeamAdapter.ts  # customTeamToDisplayName, customTeamToGameId,
    │   │   │                             #   customTeamToPlayerOverrides, resolveTeamLabel, etc.
    │   │   ├── hooks/
    │   │   │   └── useImportCustomTeams.ts  # Shared import logic: file upload, paste JSON, clipboard paste,
    │   │   │                                #   duplicate-player confirmation flow
    │   │   ├── generation/             # The two demo teams, with everything about them written down
    │   │   ├── shortRoster.ts          # How many of its 26 players a team is missing, and whether it can play
    │   │   └── storage/
    │   │       ├── fillTeam.ts             # Brings in only the players a saved team is missing
    │   │       ├── updateDemoTeams.ts      # Gives untouched demo teams of older versions today's players
    │   │       ├── customTeamStore.ts      # CustomTeamStore singleton + makeCustomTeamStore() factory
    │   │       ├── customTeamExportImport.ts  # Barrel re-export: export, import and fingerprint helpers
    │   │       ├── schemaV1.ts             # teams (v6) + players (v1) schemas
    │   │       └── types.ts                # TeamRecord, TeamPlayer, CreateCustomTeamInput, …
    │   └── gameplay/               # Gameplay simulation engine, shell components, hooks, and pages
    │       ├── analytics/          # Reports game starts and finishes; see docs/analytics.md
    │       ├── components/
    │       │   ├── AppShell/
    │       │   │   └── index.tsx       # Pure layout component: renders <Outlet context={outletContext} />; provides AppShellOutletContext
    │       │   │                       #   AppShellOutletContext: { onStartGame, onLoadSave, onGameSessionStarted, onNewGame, onLoadSaves, onManageTeams, onResumeCurrent, onHelp, onBackToHome, hasActiveSession }
    │       │   ├── HomeScreen/
    │       │   │   ├── index.tsx       # Home screen: New Game / Load Saved Game / Manage Teams / Help buttons
    │       │   │   └── styles.ts       # Styled components for home screen
    │       │   ├── Ball/
    │       │   │   ├── constants.ts    # hitDistances: pixel travel distance per Hit type
    │       │   │   ├── styles.ts       # Baseball keyframes + Baseball styled-component
    │       │   │   └── index.tsx       # Ball animation component; key={pitchKey} restarts CSS animation
    │       │   ├── DecisionPanel/
    │       │   │   ├── constants.ts    # DECISION_TIMEOUT_SEC (10), NOTIF_TAG ("manager-decision")
    │       │   │   ├── DecisionButtons.tsx      # Decision action button groups per decision kind
    │       │   │   ├── notificationHelpers.ts   # showManagerNotification, closeManagerNotification
    │       │   │   ├── styles.ts       # Styled components for DecisionPanel layout + button variants (ActionButton, SkipButton, Prompt, Odds)
    │       │   │   └── index.tsx       # Manager decision UI: prompt, buttons, 10s countdown bar
    │       │   ├── Diamond/
    │       │   │   ├── index.tsx       # Baseball diamond — self-contained with FieldWrapper container
    │       │   │   └── styles.ts       # Styled components for diamond layout
    │       │   ├── Game/
    │       │   │   ├── index.tsx       # Opens RxDB, dynamically loads the engine adapter, and wraps providers
    │       │   │   ├── ErrorBoundary.tsx  # React error boundary — catches render errors, clears stale localStorage keys
    │       │   │   ├── GameInner.tsx   # Top-level in-game layout: score, controls, field, log and decisions
    │       │   │   └── styles.ts       # Styled components for game layout
    │       │   ├── GameControls/
    │       │   │   ├── index.tsx       # GameControls component — renders controls using useGameControls hook
    │       │   │   ├── constants.ts    # SPEED_SLOW (1200ms), SPEED_NORMAL (700ms), SPEED_FAST (150ms), SPEED_INSTANT (0)
    │       │   │   ├── styles.ts       # All styled components: controls layout, HelpButton, Button, VolumeControls, ManagerMode
    │       │   │   ├── useGameControls.ts  # Hook: wires all game-controls hooks + localStorage state
    │       │   │   ├── ManagerModeControls.tsx  # Manager Mode checkbox, team/strategy selectors, notif badge
    │       │   │   └── VolumeControls.tsx  # Announcement + alert volume sliders with mute toggles
    │       │   ├── LineScore/
    │       │   │   ├── index.tsx       # Score/inning/strikes/balls/outs + FINAL banner when gameOver
    │       │   │   └── styles.ts       # Styled components for line score
    │       │   ├── PlayAnnouncer/index.tsx  # Reads each play out to screen readers, in Classic and in the 3D overlay
    │       │   ├── PlayByPlay/
    │       │   │   ├── styles.ts       # Styled components for the play-by-play
    │       │   │   └── index.tsx       # A line for each play (context/playLines.ts), or every pitch
    │       │   ├── PlayerStatsPanel/
    │       │   │   ├── styles.ts       # Styled components for stats table + player detail panel
    │       │   │   ├── PlayerDetails.tsx  # Expanded per-batter stats (AVG/OBP/SLG/OPS + counting stats)
    │       │   │   └── index.tsx       # Live batting stats table
    │       │   ├── RootLayout/index.tsx  # Top-level layout wrapper with ErrorBoundary
    │       │   ├── StrategyPicker/
    │       │   │   ├── index.tsx       # The team's strategy, and the list to change it: a bottom sheet on phones, in place elsewhere
    │       │   │   ├── StrategyChoices.tsx  # One button a strategy; the pinch hitter prompt uses it too
    │       │   │   └── strategies.ts   # What each strategy gains and costs, in a line
    │       │   ├── SubstitutionPanel/index.tsx  # Pinch hitter substitution UI
    │       │   ├── TeamTabBar/
    │       │   │   ├── styles.ts       # Styled components for team tab bar
    │       │   │   └── index.tsx       # Tab bar for switching between home/away team stats
    │       │   └── UmpireCrew/
    │       │       ├── styles.ts       # Styled components for the umpire list
    │       │       └── index.tsx       # Names the four umpires working the game
    │       ├── constants/
    │       │   └── pitchTypes.ts       # PitchType enum + selectPitchType, pitchName helpers
    │       ├── umpires/                # Who umpires each game (never touches the shared PRNG)
    │       │   ├── types.ts            # Umpire, GameUmpires
    │       │   ├── pool.ts             # 40 invented umpires in 10 crews; list order is part of the seed contract
    │       │   └── assignUmpires.ts    # umpiresForSeed (exhibition), umpiresForSeasonGame (series crews, daily rotation)
    │       ├── context/                # Simulation engine — strict cycle-free dependency order
    │       │   ├── index.tsx           # GameContext, useGameContext(), State, ContextValue, GameProviderWrapper
    │       │   │                       #   Exports: LogAction, GameAction, Strategy, DecisionType, OnePitchModifier
    │       │   ├── strategy.ts         # stratMod(strategy, stat) — probability multipliers per strategy
    │       │   ├── advanceRunners.ts   # advanceRunners(type, baseLayout) — pure base-advancement logic
    │       │   ├── gameOver.ts         # checkGameOver, checkWalkoff, nextHalfInning
    │       │   ├── playerOut.ts        # playerOut — handles out count, 3-out half-inning transitions
    │       │   ├── ballInPlay/         # Pure model of a batted ball: launch → flight → pursuit → throws and runners
    │       │   │                       #   policy.ts holds the players' choices; playInput.ts is the only file that reads State
    │       │   ├── earnedRuns.ts       # Which runs are unearned
    │       │   ├── hitBall.ts          # handleBallInPlay + applyPlay (writes a play into State); hitBall for walks and bunts
    │       │   ├── buntAttempt.ts      # buntAttempt — fielder's choice, sacrifice bunt, bunt single, pop-out
    │       │   ├── playerActions.ts    # playerStrike, playerBall, playerWait, stealAttempt
    │       │   ├── reducer.ts          # Reducer factory; exports detectDecision(), re-exports stratMod
    │       │   ├── fieldingDecision.ts # detectFieldingDecision(): intentional walk for the team in the field
    │       │   ├── handlers/           # Action-specific reducer handlers (decisions, lifecycle, setup, sim)
    │       │   ├── pitchLocation/      # Where each pitch crossed the plate (State.atBatPitches); never affects results
    │       │   └── pitchSimulation/    # Pitch simulation modules (battedBall, fatigue, swingDecision, swingOutcome)
    │       ├── hooks/
    │       │   ├── useAutoPlayScheduler.ts  # Speech-gated setTimeout scheduler; pauses on manager decisions
    │       │   ├── useGameAudio.ts     # Victory fanfare + 7th-inning stretch audio playback
    │       │   ├── useGameRefs.ts      # Tracks skipDecision state to prevent re-offering same decision
    │       │   ├── useHomeScreenMusic.ts  # Background music playback on the Home screen
    │       │   ├── usePitchDispatch.ts # Pitch handler — returns handlePitch callback
    │       │   ├── usePlayerControls.ts  # All UI event handlers (volume, mute, manager mode)
    │       │   └── useVolumeControls.ts  # Volume/mute state for music (consumed by AppShell + HomeScreen)
    │       ├── pages/
    │       │   └── GamePage/index.tsx  # /game route — renders <Game /> component
    │       └── utils/
    │           ├── announce.ts         # Barrel re-export: audio + homeMusic + tts
    │           ├── audio.ts            # Web Audio API: playDecisionChime, playVictoryFanfare, play7thInningStretch
    │           ├── getRandomInt.ts     # Random number helper — delegates to rng.ts random()
    │           ├── homeMusic.ts        # Home screen looping background music
    │           ├── homeMusicNotes.ts   # The theme's notes, and its simple built-in version
    │           ├── homeTheme.ts        # Loads and plays the recorded theme (assets/main-theme.mp3, built by scripts/music/)
    │           ├── themePlace.ts       # How far the theme got, for the next page to carry on (app and help site)
    │           └── tts.ts              # Web Speech API: announce, cancelAnnouncements, setSpeechRate, isSpeechPending
    ├── shared/                     # Genuinely cross-feature utilities (2+ unrelated features)
    │   ├── components/PageLayout/
    │   │   └── styles.ts           # PageContainer, PageHeader, BackBtn — shared page chrome
    │   ├── components/UpdateBanner/ # The notice of a new version: what is new, Later and Update now
    │   ├── components/UpdateButton/ # Opens that notice again; context.ts tells whether a version waits
    │   ├── components/StudioIntro/ # The studio's intro on top of the app: once per device, on the home screen, any tap skips it
    │   │   ├── index.tsx           # The full-screen dialog and its timing
    │   │   ├── bigChew.ts          # Draws a given moment of the intro on a canvas
    │   │   ├── art.ts              # The lark's and the letters' shapes
    │   │   ├── sound.ts            # Its sound, where the browser allows it (big-chew.mp3, built by scripts/music/studioIntro.ts)
    │   │   ├── turn.ts             # Lets the home screen's music wait for the intro
    │   │   └── seen.ts             # When the intro is due, and the localStorage key that says it was shown
    │   ├── constants/
    │   │   └── hitTypes.ts         # Hit enum: Single, Double, Triple, Homerun, Walk
    │   ├── hooks/
    │   │   └── useCustomTeams.ts   # Loads team rosters from CustomTeamStore and exposes refresh()
    │   └── utils/
    │       ├── analytics.ts        # sendEvent: fixed codes to PostHog (public/visits.js)
    │       ├── reportPages.ts      # Reports each page that opens, by its route
    │       ├── pageTitles.ts       # Names the browser tab after the page that is open; see docs/seo.md
    │       ├── logger.ts           # Shared colored console logger; exports createLogger(tag) + appLog singleton
    │       ├── mediaQueries.ts     # Breakpoints + mq helpers: mq.mobile, mq.desktop, mq.tablet, mq.notMobile
    │       ├── rng.ts              # Seeded PRNG (mulberry32): initSeed, reinitSeed, random, getSeed, getRngState, restoreRng, restoreSeed, generateFreshSeed
    │       ├── roster.ts           # Roster helpers used by gameplay, customTeams, and careerStats
    │       ├── saves.ts            # currentSeedStr() — returns current seed as base-36 string
    │       └── stats/
    │           └── computeBattingStatsFromLogs.ts  # Batting stat aggregation (used by gameplay + careerStats)
```

Code that runs without the app lives in `packages/`, and each package has a README: [engine](../packages/engine/README.md), [league](../packages/league/README.md), [scene3d](../packages/scene3d/README.md). See also [Packages](architecture.md#packages).

Tests are **co-located** next to their source files (e.g. `src/features/gameplay/context/strategy.test.ts`, `src/features/gameplay/hooks/useGameAudio.test.ts`, `src/features/gameplay/components/Ball/Ball.test.tsx`). The only test files that do NOT live next to a source file are the shared helpers in `src/test/` and `src/test/safetyNet/`, which checks recorded leagues and old databases and must not move with the code it checks.

---

## Path Aliases

All cross-directory imports use aliases (configured in `tsconfig.json` and `vite.config.ts`):

| Alias        | Resolves to      | Notes                                                      |
| ------------ | ---------------- | ---------------------------------------------------------- |
| `@feat/*`    | `src/features/*` | **Preferred** for all feature code                         |
| `@shared/*`  | `src/shared/*`   | Genuinely cross-feature utilities                          |
| `@storage/*` | `src/storage/*`  | Shared persistence infra (DB wiring, thin type re-exports) |
| `@test/*`    | `src/test/*`     | Test helpers                                               |

Same-directory imports remain relative (e.g. `"./styles"`, `"./constants"`).
