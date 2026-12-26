import type { OldPitchType } from "@feat/gameplay/constants/pitchTypes";

import type { BattedBallType } from "../pitchSimulation";
import type { Strategy } from "../playerTypes";
import { clamp } from "./playMath";
import type { Roll } from "./playRng";
import { rollBell } from "./playRng";

/** How the ball leaves the bat. */
export interface Launch {
  exitVelocityMph: number;
  launchAngle: number;
  /** Spray angle in degrees: 0 center field, + toward right field, ±45 the foul lines. */
  angle: number;
}

/** The pitch that was hit. Location: x grows toward first base, ±1 is the edge of the zone. */
export interface HitPitch {
  pitchType?: OldPitchType;
  location?: { x: number; y: number };
}

export interface LaunchOptions {
  contact: BattedBallType;
  batterSide: "R" | "L";
  batterPowerMod: number;
  pitcherVelocityMod: number;
  strategy: Strategy;
  pitch?: HitPitch;
}

interface ContactShape {
  speed: [mean: number, spread: number];
  loft: [mean: number, spread: number, min: number, max: number];
  /** Degrees toward the batter's pull side. Grounders are pulled, flies are not. */
  pull: number;
  spraySpread: number;
}

const CONTACT_SHAPES: Record<BattedBallType, ContactShape> = {
  pop_up: { speed: [74, 9], loft: [63, 9, 46, 84], pull: -3, spraySpread: 24 },
  weak_grounder: { speed: [69, 14], loft: [-15, 11, -55, 5], pull: 12, spraySpread: 24 },
  hard_grounder: { speed: [97, 6], loft: [-3, 5, -18, 7], pull: 12, spraySpread: 22 },
  line_drive: { speed: [94, 10], loft: [16, 5, 7, 27], pull: 5, spraySpread: 22 },
  medium_fly: { speed: [84, 9], loft: [36, 7, 24, 52], pull: -4, spraySpread: 22 },
  deep_fly: { speed: [103, 4.5], loft: [29, 4.5, 20, 42], pull: 4, spraySpread: 22 },
};

/** Timing: a batter is late on a fastball and out in front of slower pitches. */
const PITCH_PULL: Record<OldPitchType, number> = {
  fastball: -2,
  slider: 1,
  curveball: 3,
  changeup: 4,
};

const STRATEGY_SWING: Record<Strategy, { speed: number; loft: number; pull: number }> = {
  balanced: { speed: 0, loft: 0, pull: 0 },
  aggressive: { speed: 0.5, loft: 0, pull: 2 },
  patient: { speed: 0, loft: 0, pull: -1 },
  contact: { speed: -1.5, loft: -1, pull: -4 },
  power: { speed: 1.5, loft: 1.5, pull: 4 },
};

const FAIR_LIMIT = 44;

/** Folds an angle past a foul line back into fair ground, because this ball is in play. */
const keepFair = (angle: number): number => {
  if (angle > FAIR_LIMIT) return Math.max(-FAIR_LIMIT, 2 * FAIR_LIMIT - angle);
  if (angle < -FAIR_LIMIT) return Math.min(FAIR_LIMIT, -2 * FAIR_LIMIT - angle);
  return angle;
};

export const launchBall = (
  { contact, batterSide, batterPowerMod, pitcherVelocityMod, strategy, pitch }: LaunchOptions,
  roll: Roll,
): Launch => {
  const shape = CONTACT_SHAPES[contact];
  const swing = STRATEGY_SWING[strategy];
  const towardPull = batterSide === "R" ? -1 : 1;

  const [speedMean, speedSpread] = shape.speed;
  const exitVelocityMph = clamp(
    speedMean + swing.speed + batterPowerMod * 0.12 + rollBell(roll) * speedSpread,
    45,
    117,
  );

  const [loftMean, loftSpread, loftMin, loftMax] = shape.loft;
  const launchAngle = clamp(loftMean + swing.loft + rollBell(roll) * loftSpread, loftMin, loftMax);

  const location = pitch?.location;
  const inside = location ? clamp(location.x * towardPull, -1.5, 1.5) : 0;
  const pull =
    shape.pull +
    swing.pull +
    batterPowerMod * 0.15 -
    pitcherVelocityMod * 0.1 +
    (pitch?.pitchType ? PITCH_PULL[pitch.pitchType] : 0) +
    inside * 7;
  const angle = keepFair(pull * towardPull + rollBell(roll) * shape.spraySpread);

  return { exitVelocityMph, launchAngle, angle };
};
