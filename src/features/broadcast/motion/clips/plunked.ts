import type { Vec3 } from "@feat/broadcast/field/geometry";

import { hand } from "../arms";
import type { ArmKey } from "../clip";
import type { Keys } from "../tracks";
import { batArmL, batArmR, batTake, PITCHER, stance } from "./batting";
import { BAT_REST, batWithChest, gesture, inStance } from "./neutral";
import type { AuthoredClip, ClipContext } from "./shared";
import { at } from "./shared";

type Row = readonly number[];

/** Seconds into the clip at which the ball gets there, as on any other pitch. */
const HIT = 0.62;
/** Until here it is a pitch to hit. Then there is time to turn, and none to get out of the way. */
const SEEN = 0.42;
/** How far from the plate they end up, as after stepping out for any other reason. */
const OUT = 0.75;

interface Hurt {
  /** The body as the ball arrives: hips and front shoulder turned in, back to the pitcher. */
  turned: { pelvis: Row; hips: Row; chest: Row };
  /** Knocked by it a moment later. */
  jolted: { pelvis: Row; hips: Row; chest: Row };
  /** Bent over the sore spot after stepping away. */
  doubled: { pelvis: Row; hips: Row; chest: Row };
  /** The free hand on the sore spot, from the back shoulder. */
  holds: ArmKey[1];
  /** Metres the front foot is lifted on the way out; a sore leg barely comes up and is dragged. */
  lift: number;
}

/** On the arm, the ribs or the back. */
const HIGH: Hurt = {
  turned: { pelvis: [-0.02, 0.83, -0.16], hips: [-34, 27, 4], chest: [-32, 24, 2] },
  jolted: { pelvis: [-0.13, 0.86, -0.17], hips: [-44, 10, -7], chest: [-38, -6, -15] },
  doubled: { pelvis: [-0.03, 0.87, -0.6], hips: [-22, 24, 0], chest: [-14, 24, 6] },
  holds: hand("r", [-0.36, -0.2, 0.22], { elbow: [0.3, -0.9, 0.35], turn: 20 }),
  lift: 0.07,
};
/** On the hip or the leg. */
const LOW: Hurt = {
  turned: { pelvis: [-0.04, 0.82, -0.21], hips: [-40, 24, 2], chest: [-24, 18, 0] },
  jolted: { pelvis: [-0.17, 0.8, -0.28], hips: [-50, 32, -10], chest: [-20, 24, 9] },
  doubled: { pelvis: [-0.09, 0.84, -0.6], hips: [-20, 34, -4], chest: [-6, 26, 4] },
  holds: hand("r", [-0.16, -0.44, 0.24], { elbow: [0.6, -0.7, -0.3], turn: 20 }),
  lift: 0.03,
};

/** Folding up around it, already on the way out of the box. */
const CURLS: Hurt["turned"] = {
  pelvis: [-0.09, 0.81, -0.24],
  hips: [-36, 30, 0],
  chest: [-24, 26, 3],
};

/** Head down and away, behind the front shoulder. */
const TUCKED: Vec3 = [-1.0, 0.45, 1.5];
const GROUND: Vec3 = [0.1, 0, 0.5];

/**
 * The pitch gets the batter. They stride as if to hit it, see it late, turn the front shoulder and
 * the back into it, take the blow, step away bent over with a hand on the sore spot, look out at
 * the pitcher and straighten up.
 */
const plunked = ({ style, side }: ClipContext, hurt: Hurt): AuthoredClip => {
  const from = inStance(style);
  const stands = stance(style);
  const take = batTake({ style, side });
  const strides = (keys: Keys): Keys => keys.filter(([t]) => t > 0 && t <= SEEN);
  const { turned, jolted, doubled, holds, lift } = hurt;
  // The hands stay where they were at the shoulder, so the bat goes round with the chest.
  const carried = (t: number, trunk: Hurt["turned"], from: Row = stands.bat): number[] => [
    t,
    ...batWithChest(from, stands, trunk),
  ];
  const nods = 4 + style * 4;
  const straight = HIT + 2.35;
  return gesture({
    from,
    to: BAT_REST,
    move: [0, -OUT],
    duration: HIT + 2.9,
    markers: { plant: 0.41, contact: HIT },
    sway: 0.4,
    pelvis: [
      ...strides(take.pelvis),
      [HIT, ...turned.pelvis],
      [HIT + 0.08, ...jolted.pelvis],
      [HIT + 0.28, ...CURLS.pelvis],
      [HIT + 0.6, ...doubled.pelvis],
      [HIT + 1.45, doubled.pelvis[0] + 0.03, doubled.pelvis[1] + 0.02, doubled.pelvis[2] - 0.03],
      [straight, 0, 0.95, -OUT - 0.02],
    ],
    hips: [
      ...strides(take.hips),
      [HIT, ...turned.hips],
      [HIT + 0.08, ...jolted.hips],
      [HIT + 0.28, ...CURLS.hips],
      [HIT + 0.6, ...doubled.hips],
      [HIT + 1.45, doubled.hips[0] + 8, doubled.hips[1] - 5, 0],
      [straight, 4, 7, 0],
    ],
    chest: [
      ...strides(take.chest),
      [HIT, ...turned.chest],
      [HIT + 0.08, ...jolted.chest],
      [HIT + 0.28, ...CURLS.chest],
      [HIT + 0.6, ...doubled.chest],
      [HIT + 1.1, doubled.chest[0], doubled.chest[1] + nods, doubled.chest[2]],
      [HIT + 1.45, doubled.chest[0] + 6, doubled.chest[1] - 4, 2],
      [straight, -4, 10, 1],
    ],
    look: [
      [SEEN, ...PITCHER],
      [HIT - 0.08, 1.7, 0.8, 1.6],
      [HIT + 0.06, ...TUCKED],
      [HIT + 0.3, ...TUCKED],
      [HIT + 0.6, ...GROUND],
      [HIT + 1.4, ...GROUND],
      [HIT + 1.75, ...PITCHER],
      [straight, ...PITCHER],
    ],
    footL: [
      ...strides(take.footL),
      // The front foot spins in on its toes with the hip, and comes off the ground with the blow.
      [HIT, 0.55, 0, 0.09, -14, 18],
      [HIT + 0.13, 0.4, lift, 0.02, -24, 16],
      [HIT + 0.28, 0.27, 0, -0.08, -18, 0],
      [HIT + 0.5, 0.27, 0, -0.08, -18, 0],
      [HIT + 0.63, 0.26, lift, -0.3, -8, 12],
      [HIT + 0.78, 0.22, 0, -0.5, 0, 0],
      [HIT + 1.75, 0.22, 0, -0.5, 0, 0],
      [HIT + 1.95, 0.2, 0.05, -0.62, 6, 10],
      at(HIT + 2.12, BAT_REST.footL, 0, -OUT),
    ],
    footR: [
      [SEEN, ...stands.footR],
      [HIT, stands.footR[0], 0, stands.footR[2], -20, 6],
      [HIT + 0.26, stands.footR[0], 0, stands.footR[2], -24, 8],
      [HIT + 0.38, -0.33, 0.06, -0.2, -26, 14],
      [HIT + 0.5, -0.26, 0, -0.5, -24, 0],
      [HIT + 1.3, -0.26, 0, -0.5, -24, 0],
      [HIT + 1.48, -0.22, 0.05, -0.62, -18, 10],
      at(HIT + 1.65, BAT_REST.footR, 0, -OUT),
    ],
    bat: [
      ...strides(take.bat as Keys).filter(([t]) => t < SEEN - 0.02),
      carried(HIT, turned),
      carried(HIT + 0.08, jolted),
      carried(HIT + 0.28, CURLS),
      [HIT + 0.65, ...batWithChest(BAT_REST.bat as Row, BAT_REST, doubled)],
      [
        HIT + 1.45,
        ...batWithChest(BAT_REST.bat as Row, BAT_REST, {
          pelvis: [doubled.pelvis[0] + 0.03, doubled.pelvis[1] + 0.02, doubled.pelvis[2] - 0.03],
          hips: [doubled.hips[0] + 8, doubled.hips[1] - 5, 0],
          chest: [doubled.chest[0] + 6, doubled.chest[1] - 4, 2],
        }),
      ],
    ],
    armL: [
      [HIT + 0.25, batArmL],
      [HIT + 0.65, BAT_REST.armL],
    ],
    armR: [
      [HIT + 0.18, batArmR],
      [HIT + 0.42, hand("r", [0.02, -0.38, 0.3], { elbow: [0.5, -0.8, -0.3], turn: 15 })],
      [HIT + 0.66, holds],
      [HIT + 1.5, holds],
      [HIT + 2.05, hand("r", [0.1, -0.44, 0.16], { elbow: [0.5, -0.7, -0.5] })],
    ],
    gripR: [
      [HIT + 0.18, 1],
      [HIT + 0.4, 0.3],
      [HIT + 0.7, 0.5],
      [HIT + 1.5, 0.5],
    ],
    onBat: [
      [HIT + 0.18, 1, 1],
      [HIT + 0.36, 1, 0],
    ],
  });
};

export const batPlunkedHigh = (context: ClipContext): AuthoredClip => plunked(context, HIGH);
export const batPlunkedLow = (context: ClipContext): AuthoredClip => plunked(context, LOW);
