import type { PitchType } from "@feat/gameplay/constants/pitchTypes";

import type { EffectiveBatterSide } from "../handednessMatchup";
import type { PitchReading } from "./reading";

/**
 * Where a pitch crossed the plate, in strike-zone units rather than inches so it fits
 * a batter of any height: the zone runs from -1 to 1 on both axes and (0, 0) is its middle.
 *
 * `x` grows toward the catcher's right (first-base side), so a right-handed batter stands
 * on the negative side. `y` grows upward.
 */
export interface PitchLocation {
  x: number;
  y: number;
}

export type RecordedPitchOutcome =
  | "ball"
  | "called_strike"
  | "swinging_strike"
  | "foul"
  | "in_play"
  | "intentional_walk";

/** One pitch of an at-bat. The call and the location are separate facts: never infer one from the other. */
export interface PitchRecord {
  /**
   * `State.pitchKey` just before the pitch: unique within a game, but not consecutive
   * (steals advance it, and ball four advances it twice).
   */
  pitchKey: number;
  batterId: string;
  /** Null when the team has no known pitcher. */
  pitcherId: string | null;
  /** The side the batter hit from; switch-hitters are already resolved. */
  batterSide: EffectiveBatterSide;
  pitcherHand: "R" | "L";
  /** Null for bunts and intentional walks, where the simulator picks no pitch type. */
  pitchType: PitchType | null;
  outcome: RecordedPitchOutcome;
  bunt: boolean;
  /** The count before the pitch. */
  balls: number;
  strikes: number;
  location: PitchLocation;
  /** Only from the new engine: today's engine throws no pitch at any speed, so never make one up. */
  reading?: PitchReading;
}
