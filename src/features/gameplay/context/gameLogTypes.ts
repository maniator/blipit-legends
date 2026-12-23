import { Hit } from "@shared/constants/hitTypes";

export type PlayLogEntry = {
  inning: number;
  half: 0 | 1; // 0 = top (away bats), 1 = bottom (home bats)
  batterNum: number; // 1–9 (batting-order slot)
  /** Player ID of the batter (roster player ID). */
  playerId: string;
  /** Display name of the batter at the time of the hit. */
  batterName?: string;
  team: 0 | 1;
  event: Hit; // hit type (includes Walk)
  runs: number; // runs scored on this play
  /**
   * RBI credited to the batter on this play.
   * Equals runsScored for hits (single/double/triple/homerun) and walks
   * (including bases-loaded walks). Sac bunts and fielder's choice plays
   * are not credited with RBI in this simulator (simplified rule — those
   * plays resolve through outLog, not playLog).
   */
  rbi?: number;
};

export type StrikeoutEntry = {
  team: 0 | 1;
  batterNum: number; // 1–9 (batting-order slot)
  /** Player ID of the batter (roster player ID). */
  playerId: string;
  /**
   * Set to `true` when this out was a sacrifice fly (runner on 3rd tagged up after the catch and scored).
   * Sac flies count as a plate appearance but NOT as an at-bat, and the batter earns RBI.
   * Omitted (undefined / falsy) for all other out types.
   */
  isSacFly?: boolean;
  /**
   * RBI credited on this play: a sacrifice fly, a run on a ground out, or a run that would
   * have scored without the error. Omitted when nobody was driven in.
   */
  rbi?: number;
  /**
   * A plate appearance that is neither an at-bat nor a sacrifice fly: a sacrifice bunt or a hit
   * batter. Set by the new engine only.
   */
  noAtBat?: boolean;
  /**
   * Set to `true` when the batter reached base on a fielding error. It is an at-bat without a
   * hit, so it lives in this log, but nobody was put out.
   */
  reachedOnError?: boolean;
};

/** One fielding error, charged to the player who made it. */
export type ErrorEntry = {
  inning: number;
  /** The team in the field. */
  team: 0 | 1;
  /** Roster player ID, or an empty string when the fielder is unknown. */
  playerId: string;
  position: string;
  kind: "bobble" | "throw" | "drop";
};

/**
 * One entry per pitcher-appearance in the current game.
 * Tracked incrementally in state and used to compute PitcherGameStatRecord rows at FINAL.
 *
 * `teamIdx` is the PITCHING team (fielding), not the batting team.
 * The corresponding fielding team is: `1 - state.atBat` when the entry is updated.
 */
export type PitcherLogEntry = {
  /** Team index for the PITCHING team (0 = away pitching, 1 = home pitching). */
  teamIdx: 0 | 1;
  /** Roster player ID of this pitcher. */
  pitcherId: string;
  /** Inning when this pitcher entered. */
  inningEntered: number;
  /** Half-inning when this pitcher entered (0=top/away batting, 1=bottom/home batting). */
  halfEntered: 0 | 1;
  /** Score [away, home] when this pitcher entered — used to compute SV/HLD/BS. */
  scoreOnEntry: [number, number];
  outsPitched: number;
  battersFaced: number;
  /** Total pitches thrown in this appearance (balls put in play, strikes, balls, fouls). */
  pitchesThrown: number;
  hitsAllowed: number;
  walksAllowed: number;
  strikeoutsRecorded: number;
  runsAllowed: number;
  /**
   * Whether the other team tied the game or went ahead while this pitcher was in. Absent in games
   * of today's engine and in older saves.
   */
  gaveUpLead?: boolean;
  /** How many runners were on base when this pitcher came in. Absent in the same games. */
  runnersOnEntry?: number;
  /** Runs in `runsAllowed` that scored because of errors. Absent in older saves. */
  unearnedRuns?: number;
  homersAllowed: number;
};

/** One line of the play-by-play: a finished turn at bat, a steal, a run or a new player. */
export interface PlayLine {
  inning: number;
  /** 0 = top (away bats), 1 = bottom (home bats). */
  half: 0 | 1;
  /** The scorer's short form, such as "1B" or "K". */
  tag: string;
  /** Who did what, by name, without a full stop. */
  text: string;
  runs: number;
}
