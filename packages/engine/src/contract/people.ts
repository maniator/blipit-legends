/** 0 is the away team, 1 the home team. */
export type Side = 0 | 1;
/** 1 to 3 are the bases, 4 is home. */
export type Bag = 1 | 2 | 3 | 4;
export type PlayerId = string;
export type Hand = "R" | "L";
export type FieldSpot = "P" | "C" | "1B" | "2B" | "3B" | "SS" | "LF" | "CF" | "RF";
export type LineupSpot = FieldSpot | "DH";

/**
 * Ratings run from -20 to 20 around an average player at 0. The team editor stores other numbers;
 * whoever makes the team sheet converts them, as today's game does at the start of a game.
 */
export interface Ratings {
  contact: number;
  power: number;
  speed: number;
  stamina: number;
  velocity: number;
  control: number;
  movement: number;
  fielding: number;
}

export interface Player {
  id: PlayerId;
  name: string;
  bats: Hand | "S";
  throws: Hand;
  ratings: Ratings;
  /**
   * How rested a player is, from 1 (fresh, also when absent) down to 0. Whoever runs the season
   * sets it; the engine decides what it does to a pitch or a swing.
   */
  condition?: number;
  /** Starts one of the next games: the computer brings them in only when somebody batted for the pitcher and nobody else is left. */
  startsSoon?: boolean;
  /** Absent until teams store it. Reach and stride follow from it then. */
  heightCm?: number;
}

/**
 * What kind of manager the computer is for a team. Each trait runs from -1 to 1, and 0 is an
 * average one of the major leagues.
 */
export interface ManagerStyle {
  /** Changes pitchers late (-1) or early (1). */
  hook: number;
  /** Seldom steals (-1) or often (1). */
  steals: number;
  /** Keeps his regulars in (-1) or uses his bench (1), for pinch hitters and pinch runners. */
  bench: number;
}

export interface TeamSheet {
  id: string;
  name: string;
  players: Readonly<Record<PlayerId, Player>>;
  /** Nine batters in order, with the spot each one plays. */
  lineup: readonly { id: PlayerId; spot: LineupSpot }[];
  startingPitcher: PlayerId;
  bench: readonly PlayerId[];
  bullpen: readonly PlayerId[];
  /**
   * Who manages while no person does. Absent in games from before managers had a style: their
   * computer goes on by the rules it began with, in `brains/manager.ts`.
   */
  manager?: ManagerStyle;
}
