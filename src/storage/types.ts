// Central re-export hub — feature-owned types live in their feature's storage/types.ts.
// All public @storage/types imports remain valid through these re-exports.

export type {
  BatterGameStatRecord,
  BattingLeader,
  CompletedGameRecord,
  ExportedGameHistory,
  ImportGameHistoryResult,
  PitcherGameStatRecord,
  PitchingLeader,
  TeamCareerBattingStatsRow,
  TeamCareerPitchingStatsRow,
  TeamCareerSummary,
} from "@feat/careerStats/storage/types";
export type {
  BatterPlayerRecord,
  CreateCustomTeamInput,
  CustomTeamMetadata,
  ExportedCustomTeams,
  JerseyFront,
  JerseyStripes,
  PitcherPlayerRecord,
  PlayerLook,
  PlayerRecord,
  TeamBatterPlayer,
  TeamColors,
  TeamJersey,
  TeamPitcherPlayer,
  TeamPlayer,
  TeamPlayerBatting,
  TeamPlayerPitching,
  TeamRecord,
  TeamRoster,
  TeamWithRoster,
  UpdateCustomTeamInput,
} from "@feat/customTeams/storage/types";
export type { EngineEventsRecord, EngineGameRecord } from "@feat/engineGames/storage/types";
export type {
  SeasonGameRecord,
  SeasonLeague,
  SeasonPlayerStateRecord,
  SeasonRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
export type {
  EventRecord,
  GameEvent,
  GameSaveSetup,
  GameSetup,
  InningSnapshot,
  ProgressSummary,
  RxdbExportedSave,
  SaveRecord,
  ScoreSnapshot,
  StateSnapshot,
  V2BundleCollections,
  V2BundleHeader,
} from "@feat/saves/storage/types";

// Cross-feature / app-shell types (genuinely shared)
import type { ManagerStyle, TimeOfDay } from "@blipit/league";
import type { Handedness, TeamCustomPlayerOverrides } from "@feat/gameplay/context/playerTypes";
import type { GameUmpires } from "@feat/gameplay/umpires/types";
import type { SaveRecord } from "@feat/saves/storage/types";

export type PlayerOverrides = {
  away: TeamCustomPlayerOverrides;
  home: TeamCustomPlayerOverrides;
  awayOrder: string[];
  homeOrder: string[];
  awayBench?: string[];
  homeBench?: string[];
  awayPitchers?: string[];
  homePitchers?: string[];
  awayHandedness?: Record<string, Handedness>;
  homeHandedness?: Record<string, Handedness>;
  /**
   * Starting pitcher index into awayPitchers/homePitchers for each team.
   * null = use index 0 (default). Only meaningful for managed custom-team games.
   */
  startingPitcherIdx?: [number | null, number | null];
};

// --- App Shell / Route types ---

/** Shape for a game setup originating from the /exhibition/new page. */
export type ExhibitionGameSetup = {
  homeTeam: string;
  awayTeam: string;
  /** Human-readable display name for the home team. */
  homeTeamLabel: string;
  /** Human-readable display name for the away team. */
  awayTeamLabel: string;
  managedTeam: 0 | 1 | null;
  playerOverrides: PlayerOverrides;
  /**
   * PRNG seed for this game. When provided, GameInner will call reinitSeed()
   * before starting the game so the random sequence is deterministic.
   * Required for league season games; optional for exhibition games (which
   * already call reinitSeed via ExhibitionSetupPage before navigation).
   */
  seed?: string;
  /**
   * When true, GameInner will skip creating a mid-game RxDB save slot for this
   * session. Used for league season games, which are tracked separately via
   * seasonGames records and should not appear in the general Load Saved Game list.
   * Career-stats commits still occur via gameInstanceId regardless of this flag.
   */
  disableSave?: boolean;
  /**
   * When set, GameInner will call `applySeasonGameResult` on game completion to
   * patch the seasonGames record to 'completed', update standings on seasonTeam
   * docs, and advance seasons.currentGameDay. Only used for interactively played
   * league season games; headless games handle this in runHeadlessGame directly.
   */
  seasonGameId?: string;
  /** Set for league season games, whose crew follows the schedule. Otherwise the seed picks. */
  umpires?: GameUmpires;
  /**
   * How each team's own manager decides, away and home. Absent in a season with older rules and in
   * games from before managers had a style, which go on as they began.
   */
  managers?: [ManagerStyle, ManagerStyle];
  /** Chosen on the setup page, or set by the league's schedule. */
  timeOfDay?: TimeOfDay;
};

/** Context shape provided by AppShell through the React Router Outlet. */
export type AppShellOutletContext = {
  onStartGame: (setup: ExhibitionGameSetup) => void;
  /** Called from the saves page when the user picks a save to load. */
  onLoadSave: (slot: SaveRecord) => void;
  /** Called from the saves page once a save is deleted, to update hasActiveSession. */
  onSaveDeleted: () => void;
  /** Called by GamePage when a game session starts, to update hasActiveSession. */
  onGameSessionStarted: () => void;
  // Navigation callbacks consumed by route-level page components
  onNewGame: () => void;
  onLoadSaves: () => void;
  onManageTeams: () => void;
  onResumeCurrent: () => void;
  onHelp: () => void;
  onContact?: () => void;
  onCareerStats: () => void;
  /** True once at least one completed game has been persisted or a game just ended — gates the Career Stats entry. */
  hasCareerStats: boolean;
  onBackToHome: () => void;
  hasActiveSession: boolean;
  /** Called by GameInner (via GamePage/Game) when a game reaches FINAL, so AppShell clears hasActiveSession. */
  onGameOver: () => void;
};

/** Shape of the React Router location state used when navigating to /game. */
export type GameLocationState = {
  pendingGameSetup: ExhibitionGameSetup | null;
  pendingLoadSave: SaveRecord | null;
} | null;

/** Location state of a league game's own page: what the player pressed to open it. */
export type LeagueGameLocationState = { choice: "manage" | "watch" } | null;
