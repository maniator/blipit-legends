/**
 * Contact quality and batted-ball type resolution.
 *
 * Given that a swing made contact, resolves the contact quality (weak/medium/hard)
 * and the batted-ball type, which the ball-in-play model launches from the bat.
 */

import type { OldPitchType } from "@feat/gameplay/constants/pitchTypes";

import type { Strategy } from "../playerTypes";

/** Broad contact quality categories. */
export type ContactQuality = "weak" | "medium" | "hard";

/**
 * The type of ball put in play.
 *
 * This is the layer between contact quality and the play itself. It sets how hard and
 * how high the ball tends to leave the bat, never whether it is a hit: that depends on
 * where it goes and who gets to it (see `context/ballInPlay`).
 */
export type BattedBallType =
  | "pop_up"
  | "weak_grounder"
  | "hard_grounder"
  | "line_drive"
  | "medium_fly"
  | "deep_fly";

/**
 * Compute contact quality from a 0–99 roll and pitcher/batter modifiers.
 *
 * Extracted so it can be reused by `resolveBattedBallType` and tested in
 * isolation.
 */
export interface ResolveContactQualityOptions {
  batterPowerMod?: number;
  pitcherVelocityMod?: number;
  pitcherMovementMod?: number;
  /** Pitcher fatigue (≥ 1.0; higher = more tired, allows more hard contact). */
  fatigueFactor?: number;
  /** Handedness/platoon multiplier applied to hard-contact threshold. */
  hardContactMultiplier?: number;
}

export const resolveContactQuality = (
  contactRoll: number,
  {
    batterPowerMod = 0,
    pitcherVelocityMod = 0,
    pitcherMovementMod = 0,
    fatigueFactor = 1.0,
    hardContactMultiplier = 1,
  }: ResolveContactQualityOptions = {},
): ContactQuality => {
  // Hard contact threshold: batter power raises it; pitcher stuff lowers it;
  // fatigue raises it (tired pitchers allow more hard contact).
  const hardBase = 20;
  const hardThreshold = Math.max(
    10,
    Math.min(
      50,
      Math.round(
        (hardBase +
          Math.round(batterPowerMod / 5) -
          Math.round((pitcherVelocityMod + pitcherMovementMod) / 10) +
          Math.round((fatigueFactor - 1) * 10)) *
          hardContactMultiplier,
      ),
    ),
  );
  const mediumThreshold = Math.min(75, hardThreshold + 35);

  if (contactRoll < hardThreshold) return "hard";
  if (contactRoll < mediumThreshold) return "medium";
  return "weak";
};

/**
 * Determine the batted-ball type from contact quality and a 0–99 type roll.
 *
 * This is the explicit ball-in-play intermediate layer:
 *   contact quality → batted-ball type → launch, flight and fielding (`context/ballInPlay`)
 *
 * Hard contact skews toward deep fly balls and line drives.
 * Medium contact produces a mix of fly balls, grounders, and liners.
 * Weak contact mostly produces pop-ups and weak grounders.
 *
 * Power strategy can upgrade the batted-ball type for the same contact quality.
 */
export interface ResolveBattedBallOptions {
  strategy?: Strategy;
  batterPowerMod?: number;
  pitcherVelocityMod?: number;
  pitcherMovementMod?: number;
  /** Pitcher fatigue (≥ 1.0; higher = more tired). */
  fatigueFactor?: number;
  hardContactMultiplier?: number;
  /** The pitch that was hit. Breaking and off-speed pitches are beaten into the ground more. */
  pitchType?: OldPitchType;
}

/** Added to the type roll, so a positive number means more grounders. */
const PITCH_GROUND_TILT: Record<OldPitchType, number> = {
  fastball: -3,
  slider: 1,
  curveball: 4,
  changeup: 4,
};

export const resolveBattedBallType = (
  contactRoll: number,
  typeRoll: number,
  {
    strategy = "balanced",
    batterPowerMod = 0,
    pitcherVelocityMod = 0,
    pitcherMovementMod = 0,
    fatigueFactor = 1.0,
    hardContactMultiplier = 1,
    pitchType,
  }: ResolveBattedBallOptions = {},
): BattedBallType => {
  const quality = resolveContactQuality(contactRoll, {
    batterPowerMod,
    pitcherVelocityMod,
    pitcherMovementMod,
    fatigueFactor,
    hardContactMultiplier,
  });

  // Power strategy can upgrade the batted-ball type one tier toward extra bases.
  const powerBoost = strategy === "power" && typeRoll < 15;

  // Each list runs from balls in the air to balls on the ground.
  const roll = Math.max(0, typeRoll + (pitchType ? PITCH_GROUND_TILT[pitchType] : 0));

  switch (quality) {
    case "hard":
      if (roll < 42) return "deep_fly";
      if (roll < 75) return "line_drive";
      return "hard_grounder";

    case "medium":
      // Power boost on medium: elevate to deep fly.
      if (powerBoost) return "deep_fly";
      if (roll < 25) return "medium_fly";
      if (roll < 53) return "line_drive";
      if (roll < 74) return "hard_grounder";
      return "weak_grounder";

    case "weak":
      // Power boost on weak: elevate to medium fly.
      if (powerBoost) return "medium_fly";
      if (roll < 24) return "pop_up";
      if (roll < 34) return "medium_fly";
      if (roll < 46) return "line_drive";
      return "weak_grounder";
  }
};
