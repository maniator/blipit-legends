import type { ManagerStyle, TimeOfDay } from "@blipit/league";
import type { Hit } from "@shared/constants/hitTypes";
import type * as React from "react";

import type { GameUmpires } from "../umpires/types";
import type { BattedBallRecord } from "./ballInPlay/record";
import type { Weather } from "./ballInPlay/weather";
import type { DecisionType, OnePitchModifier } from "./decisionTypes";
import type {
  ErrorEntry,
  PitcherLogEntry,
  PlayLine,
  PlayLogEntry,
  StrikeoutEntry,
} from "./gameLogTypes";
import type { LogAction } from "./logReducer";
import type { PitchRecord } from "./pitchLocation/types";
import type {
  Handedness,
  ResolvedPlayerMods,
  Strategy,
  TeamCustomPlayerOverrides,
} from "./playerTypes";

/** Pairs are [away, home]. */
export interface OfficialScore {
  errors: [number, number];
  winnerId: string;
  loserId: string;
}

export interface State {
  /**
   * Stable identity for the current game run — generated once when a new game
   * starts (via the `reset` action) and carried in every subsequent save snapshot
   * of that run. Used as `CompletedGameRecord.id` to deduplicate career-history commits across
   * multiple mid-game save slots: finishing from Save A or Save B of the same run
   * both resolve to the same `gameInstanceId`, so only one `CompletedGameRecord` is ever written.
   *
   * Absent on saves created before this field was introduced — `useGameHistorySync`
   * falls back to `saveId` (legacy behaviour, same as before) for those saves.
   */
  gameInstanceId?: string;
  /**
   * The id that the result is counted under, when it isn't the game's own: two saves of one game
   * of the old engine became two games, and only the first to end counts.
   */
  countsAs?: string;
  inning: number;
  score: [number, number];
  teams: [string, string];
  /** Human-readable display names for the two teams. Matches the indices of `teams`. */
  teamLabels: [string, string];
  baseLayout: [number, number, number];
  outs: number;
  strikes: number;
  balls: number;
  atBat: 0 | 1; // 0 = away batting, 1 = home batting
  hitType?: Hit;
  gameOver: boolean;
  /**
   * What the official scorer of the new engine decided. Set when one of its games is over; the
   * rest of its box score is worked out from the logs below, as it is for every game.
   */
  officialScore?: OfficialScore;
  pendingDecision: DecisionType | null;
  onePitchModifier: OnePitchModifier;
  pitchKey: number;
  decisionLog: string[];
  /** The manager answered a decision in this at-bat, so no other is offered in it. */
  decisionSettled?: boolean;
  /** Except this one: a pinch runner came in whose steal has not been offered yet. */
  stealNotOffered?: boolean;
  suppressNextDecision: boolean; // true after an intentional walk; clears on next pitch
  pinchHitterStrategy: Strategy | null; // overrides manager strategy for one batter
  defensiveShift: boolean; // moves the infielders toward the batter's pull side
  /** Where the new engine has the fielders wait for the pitch, metres from home; `z` is negative. */
  fielderSpots?: Partial<Record<string, readonly [x: number, z: number]>>;
  defensiveShiftOffered: boolean; // prevents re-offering shift during the same half-inning
  batterIndex: [number, number]; // 0–8 position in the 9-batter lineup per team
  inningRuns: [number[], number[]]; // runs scored per inning index per team (sparse)
  playLog: PlayLogEntry[]; // record of every hit/walk with batter attribution
  /** The play-by-play, one line for each play, oldest first. Absent in older saves. */
  plays?: PlayLine[];
  strikeoutLog: StrikeoutEntry[]; // record of every strikeout with batter attribution
  outLog: StrikeoutEntry[]; // record of every at-bat without a hit (K + pop-out + groundout + FC + sac-bunt + reached on error)
  playerOverrides: [TeamCustomPlayerOverrides, TeamCustomPlayerOverrides]; // [away, home]
  lineupOrder: [string[], string[]]; // [away, home] batter IDs in batting order (empty = default)
  /** Bench player IDs available for substitution per team. [away, home] */
  rosterBench: [string[], string[]];
  /** Pitcher IDs in the bullpen per team. [away, home] */
  rosterPitchers: [string[], string[]];
  /** Index into rosterPitchers of the currently active pitcher per team. [away, home] */
  activePitcherIdx: [number, number];
  /**
   * Defensive slot assignment for each batting-order position per team. [away, home]
   * Each entry is the position (e.g. "SS", "CF") that the player in that batting slot
   * is assigned to play for this game. Populated from the roster at game-start via
   * `setTeams`; unchanged on substitution so the slot's assignment stays consistent
   * even after a bench player with a different natural position comes in.
   * Empty array = fall back to per-player natural position (stock teams / older saves).
   */
  lineupPositions: [string[], string[]];
  /**
   * Number of batters faced by the current pitcher per team since their last entry.
   * Reset to 0 when a new pitcher comes in. Used for fatigue tracking.
   * [away, home]
   */
  pitcherBattersFaced: [number, number];
  /**
   * Number of pitch events thrown to batters by the current pitcher per team since their last entry.
   * Reset to 0 when a new pitcher comes in. Primary workload signal for fatigue.
   * Counts every pitch event to a batter: strikes, balls, fouls, balls in play, and intentional walks.
   * An intentional walk (`intentional_walk`) is modeled as a single pitch event here (not four pitches).
   * Steal attempts do NOT count — they are baserunning events, not pitches to the batter.
   * [away, home]
   */
  pitcherPitchCount: [number, number];
  /**
   * Completed plate appearances per batter ID for this game.
   * Keyed by stable player identity so substitutions never inherit workload.
   * [away, home]
   */
  batterPlateAppearances: [Record<string, number>, Record<string, number>];
  /**
   * Player IDs that have been substituted out (no-reentry rule) per team.
   * Once a player is in this set they may not re-enter the game.
   * [away, home]
   */
  substitutedOut: [string[], string[]];
  /**
   * Player IDs occupying each base. Index 0=1st, 1=2nd, 2=3rd.
   * null = empty or identity unknown (stock teams, older saves).
   */
  baseRunnerIds: [string | null, string | null, string | null];
  /**
   * Pre-computed flat mods per player per team. Derived from playerOverrides at setTeams time.
   * All fields are guaranteed to be numbers (defaulted to 0 if absent in playerOverrides).
   * [away, home]
   */
  resolvedMods: [Record<string, ResolvedPlayerMods>, Record<string, ResolvedPlayerMods>];
  /**
   * Per-team handedness lookup by player ID. Populated at setup time from custom rosters
   * and used by gameplay/manager logic to evaluate platoon matchups.
   */
  handednessByTeam: [Record<string, Handedness>, Record<string, Handedness>];
  /**
   * Per-game pitcher appearance log. Each entry accumulates stats for one pitcher appearance.
   * Indexed by [teamIdx][entryIndex] where teamIdx is the PITCHING team.
   * Updated incrementally during play; used to build PitcherGameStatRecord rows at FINAL.
   * Outer array: [away team pitchers (index 0), home team pitchers (index 1)].
   * Falls back to [[],[]] for older saves (backfilled by backfillRestoredState).
   */
  pitcherGameLog: [PitcherLogEntry[], PitcherLogEntry[]];
  /**
   * Which hitting and fielding rules the game started under. Saves from before balls had a
   * location carry 1. They finish under the current rules.
   */
  rulesVersion: number;
  /**
   * Temperature and wind for this game, worked out from its seed when the teams are set.
   * Null in saves from before games had weather, which play on in neutral conditions.
   */
  weather: Weather | null;
  /** When the game is played. Absent in saves from before games had a time of their own. */
  timeOfDay?: TimeOfDay;
  /** The most recent ball in play, or null before the first one. */
  lastBattedBall: BattedBallRecord | null;
  /** Every fielding error in the game. The scoreboard's E column counts these. */
  errorLog: ErrorEntry[];
  /** Runners this half-inning who reached on an error, so their runs are unearned. */
  unearnedRunnerIds: string[];
  /** Those of them whose missed out still counts in `missedOuts`. */
  missedOutRunnerIds: string[];
  /** Outs that errors have cost the current pitcher this half-inning. */
  missedOuts: number;
  /**
   * The umpires working this game, set once by `setTeams` and saved with the game.
   * Absent on saves that predate umpires; readers must treat that as an average umpire.
   */
  umpires?: GameUmpires;
  /**
   * How each team's own manager decides, away and home, set once by `setTeams`. Absent in games
   * from before managers had a style and in seasons with older rules: those keep the old manager.
   */
  managers?: [ManagerStyle, ManagerStyle];
  /**
   * Pitches of the current at-bat, oldest first, each with where it crossed the plate.
   * A finished at-bat stays readable until the next one's first pitch replaces it.
   * A substitute who comes in mid-count joins the same list, so read who batted, who threw
   * and from which side on each pitch. Empty before the first pitch. A save from before this field that resumes mid-count
   * lists only the pitches thrown since: the first entry's count is then not 0-0.
   * Absent only on states built without it, such as older saves before backfill.
   */
  atBatPitches?: PitchRecord[];
  /**
   * Everyone who held each batting slot, first one first, so that a hitter who was replaced stays
   * in the batting stats. Set by the new engine only. [away, home]
   */
  slotHistory?: [string[][], string[][]];
}

export interface ContextValue extends State {
  dispatch: React.Dispatch<GameAction>;
  dispatchLog: React.Dispatch<LogAction>;
  /** Play-by-play announcement log (most recent first). */
  log: string[];
}

export type GameAction = { type: string; payload?: unknown };
