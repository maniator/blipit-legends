import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import type { ContactShape, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";

export type Vec3 = [number, number, number];

export type PlayerRole = "pitcher" | "batter" | "catcher" | "fielder" | "runner" | "umpire";
export type PlayerMotion =
  | "idle"
  | "prepare"
  | "pitch"
  | "stretch"
  | "swing"
  | "miss"
  | "bunt"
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
  | "foul-call"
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
  /** Legacy occupancy without an authoritative player ID. Visual identity only. */
  anonymousRunner?: true;
}

/** Equipment centers in field meters. The rig solves wrist and elbow positions. */
export interface HandTargets {
  glove?: Vec3;
  throwing?: Vec3;
  squeeze?: number;
  /** Roll the fingers down to scoop or tag. */
  roll?: number;
  holding?: "glove" | "throwing";
}

export interface AnimatedPlayer extends BroadcastPlayer {
  motion: PlayerMotion;
  motionProgress: number;
  facing: Vec3;
  hands?: HandTargets;
}

/** Compact, immutable projection of simulation data needed for presentation only. */
export interface BroadcastSnapshot {
  gameId?: string;
  teams: [string, string];
  teamLabels: [string, string];
  teamAbbreviations?: [string | undefined, string | undefined];
  pitcherPitchCount?: number;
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
  event?: ProjectedBroadcastEvent;
}

/** Source event, projected directly from its own before and after game states. */
export interface ProjectedBroadcastEvent {
  sequence: number;
  outcome: SimulationOutcome;
  before: BroadcastSnapshot;
  after: BroadcastSnapshot;
}

export type PlayKind = SimulationOutcome["kind"] | "other";

export interface BroadcastPlay {
  eventKey: string;
  before: BroadcastSnapshot;
  after: BroadcastSnapshot;
  kind: PlayKind;
  pitchType?: PitchType;
  swung: boolean;
  /** Batted-ball shape from the actual simulation branch. */
  contact: ContactShape;
  bunt?: boolean;
  sacrificeBunt?: boolean;
  forceBase?: 1 | 2 | 3;
  halfChanged: boolean;
  walkOff: boolean;
  intentionalWalk: boolean;
  /** Target base 2 or 3 for an actually resolved steal attempt. */
  stealBase?: 2 | 3;
}

export interface BroadcastFrame {
  ball: Vec3;
  players: AnimatedPlayer[];
  phase: "pitch" | "contact" | "field" | "reset";
}
