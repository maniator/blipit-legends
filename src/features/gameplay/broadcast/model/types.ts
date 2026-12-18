import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import type { PlayLogEntry } from "@feat/gameplay/context/gameLogTypes";

export type Vec3 = [number, number, number];

export type PlayerRole = "pitcher" | "batter" | "catcher" | "fielder" | "runner" | "umpire";
export type PlayerMotion =
  | "idle"
  | "prepare"
  | "pitch"
  | "swing"
  | "take"
  | "check"
  | "receive"
  | "block"
  | "lead"
  | "run"
  | "slide"
  | "field"
  | "catch"
  | "dive"
  | "jump"
  | "throw"
  | "tag"
  | "call"
  | "celebrate"
  | "walk";

export interface BroadcastPlayer {
  id: string;
  name: string;
  number: number;
  team: 0 | 1;
  color: string;
  role: PlayerRole;
  position: Vec3;
  heading: number;
  handedness: "R" | "L";
  /** Named defensive slot, independent of current player's natural position. */
  slot?: string;
  /** 1-3 when occupying a base; 0 at the plate. */
  base?: number;
}

export interface AnimatedPlayer extends BroadcastPlayer {
  motion: PlayerMotion;
  motionProgress: number;
  facing: Vec3;
}

/** Compact, immutable projection of simulation data needed for presentation only. */
export interface BroadcastSnapshot {
  gameId?: string;
  teams: [string, string];
  teamLabels: [string, string];
  pitchKey: number;
  inning: number;
  atBat: 0 | 1;
  outs: number;
  strikes: number;
  balls: number;
  score: [number, number];
  gameOver: boolean;
  defensiveShift: boolean;
  players: BroadcastPlayer[];
  /** Newest-first original announcements (limited to a small recent window). */
  log: string[];
  logCount: number;
  playCount: number;
  latestHit?: PlayLogEntry;
}

export type PlayKind =
  | "ball"
  | "called-strike"
  | "swinging-strike"
  | "strikeout"
  | "foul"
  | "walk"
  | "single"
  | "double"
  | "triple"
  | "home-run"
  | "groundout"
  | "flyout"
  | "double-play"
  | "fielder-choice"
  | "steal"
  | "caught-stealing"
  | "substitution"
  | "shift"
  | "other";

export interface BroadcastPlay {
  eventKey: string;
  before: BroadcastSnapshot;
  after: BroadcastSnapshot;
  kind: PlayKind;
  pitchType?: PitchType;
  swung: boolean;
  /** Bunt/grounder, low liner, normal fly, or deep drive; inferred from existing calls. */
  contact: "ground" | "line" | "fly" | "deep" | "pop";
  halfChanged: boolean;
  walkOff: boolean;
  intentionalWalk: boolean;
  /** Target base 2 or 3 for an explicitly announced steal attempt. */
  stealBase?: 2 | 3;
}

export interface BroadcastFrame {
  ball: Vec3;
  players: AnimatedPlayer[];
  phase: "pitch" | "contact" | "field" | "reset";
}
