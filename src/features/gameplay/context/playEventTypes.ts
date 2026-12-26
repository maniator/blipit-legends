import type {
  BallPath,
  Call,
  EventOf,
  Launch,
  PitchFlight,
  SwingAnswer,
  Track,
} from "@blipit/engine";
import type { PitchType } from "@feat/gameplay/constants/pitchTypes";

import type { State } from "./gameStateTypes";
import type { PitchLocation } from "./pitchLocation/types";
import type { BattedBallType } from "./pitchSimulation";

/** 0–2 = first/second/third base. */
export type BaseIndex = 0 | 1 | 2;
export type MoveOrigin = "batter" | BaseIndex;
export type MoveDestination = BaseIndex | "home" | "out";

export interface RunnerMove {
  /** Null when the simulator does not know who the runner is (older saves, some bunts). */
  playerId: string | null;
  from: MoveOrigin;
  to: MoveDestination;
  /** Where the out was made (0–2 = first–third, 3 = home). Only set for an out on the bases. */
  outAt?: BaseIndex | 3;
}

export type PitchOutcome =
  | "ball"
  | "called_strike"
  | "swinging_strike"
  | "foul"
  | "in_play"
  | "intentional_walk";

export type BattedResult =
  | "single"
  | "double"
  | "triple"
  | "homerun"
  | "ground_out"
  | "fielders_choice"
  | "reached_on_error"
  | "double_play"
  | "fly_out"
  | "sacrifice_fly"
  | "pop_out"
  | "line_out"
  | "sacrifice_bunt"
  | "bunt_out";

export interface PlayEventBase {
  /** Monotonic within one provider lifetime. */
  seq: number;
  /** Immutable authoritative snapshots on either side of the action. */
  before: State;
  after: State;
  inning: number;
  battingTeam: 0 | 1;
}

/** One thing somebody did while the ball was live, in the order in which it happened. */
export type RecordedStep = EventOf<
  "fielded" | "misplayed" | "missed" | "threw" | "touched" | "out" | "ballOver"
>;

/** What the new engine worked out about one pitch, for a picture that shows it as it was. */
export interface RecordedPitch {
  flight: PitchFlight;
  call: Call;
  /** Where the bat went and when, or that it was a bunt or a pitch taken. */
  swing: SwingAnswer;
  /** How the ball left the bat; null for a miss, and for a foul the engine says no more about. */
  launch: Launch | null;
  /** The way it went from there, in ticks of a fiftieth of a second; null without a launch. */
  path: BallPath | null;
  /** Where everybody was while the ball was in play; null when it never was. */
  track: Track | null;
  /** Everything that happened while the ball was live, in the track's ticks. */
  steps: RecordedStep[];
}

export interface PitchEvent extends PlayEventBase {
  kind: "pitch";
  batterId: string;
  pitcherId: string | null;
  pitchType: PitchType | null;
  /**
   * Where it crossed the plate; null when the simulator recorded none. An intentional walk has a
   * fixed spot far outside, which was never thrown: do not draw it.
   */
  location: PitchLocation | null;
  outcome: PitchOutcome;
  swung: boolean;
  /** How the ball came off the bat; null when it was not put in play. */
  contact: BattedBallType | "bunt" | null;
  result: BattedResult | "walk" | "strikeout" | null;
  /** Only in games on the new engine. */
  recorded?: RecordedPitch;
  moves: RunnerMove[];
  outs: number;
  runs: number;
  endsHalf: boolean;
  endsGame: boolean;
}

export interface StealEvent extends PlayEventBase {
  kind: "steal";
  batterId: string;
  pitcherId: string | null;
  success: boolean;
  /** The same as that of the pitch it came on. Only in games on the new engine. */
  recorded?: RecordedPitch;
  moves: RunnerMove[];
  outs: number;
  runs: 0;
  endsHalf: boolean;
  endsGame: boolean;
}

interface Replacement extends PlayEventBase {
  team: 0 | 1;
  inId: string;
  outId: string;
}

/** Someone off the bench takes over for a player who is on base. */
export interface PinchRunnerEvent extends Replacement {
  kind: "pinch_runner";
  base: BaseIndex;
}

export type SubstitutionEvent =
  | (Replacement & { kind: "pitching_change" | "pinch_hitter" })
  | PinchRunnerEvent;

export interface ShiftEvent extends PlayEventBase {
  kind: "defensive_shift";
  team: 0 | 1;
  on: boolean;
}

/** The game was replaced wholesale (new game, team setup, restored save). */
export interface SessionEvent extends PlayEventBase {
  kind: "session";
}

export type PlayEvent = PitchEvent | StealEvent | SubstitutionEvent | ShiftEvent | SessionEvent;
