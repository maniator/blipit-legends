import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { Physique } from "@feat/broadcast/timeline/physique";

import { FOREARM, UPPER_ARM } from "./arms";
import OUTLINE from "./bodyOutline.json";
import { shoulderOf } from "./frame";
import { boneOffset, REST_HANDS, REST_SKELETON, type Side, SIDES } from "./skeleton";
import { solveJoint, solveLimb, solveTorso } from "./solver";
import type { BodyPose, BoneName, Quat } from "./types";
import {
  add,
  addScaled,
  alignFrame,
  axisAngle,
  clamp,
  conjugate,
  cross,
  DEG,
  dot,
  length,
  lerp,
  normalize,
  rotate,
  scale,
  smooth,
  sub,
} from "./vec";

/**
 * Keeps hands, gloves and forearms out of their owner's body. Movements are made for one slim
 * figure, while players come in many builds and wear loose clothes: the same hand position that
 * hangs beside a slim hip is inside a bigger one. The outline is measured on the player models
 * (`bodyOutline.test.ts`), so it is known here without loading them.
 */

/** Body parts by the bone that carries them; the right leg is the left one mirrored. */
type PartName = keyof typeof OUTLINE.parts;
interface Part {
  bone: Vec3;
  start: Vec3;
  along: Vec3;
  /** One over the squared length of `along`. */
  inverse: number;
  long: number;
}
const { ROWS, SECTORS, ABOVE, BELOW } = OUTLINE;
const PARTS = Object.fromEntries(
  Object.entries(OUTLINE.parts).map(([name, { bone, start, end }]) => {
    const along = sub(end as unknown as Vec3, start as unknown as Vec3);
    const square = dot(along, along);
    return [
      name,
      {
        bone: REST_SKELETON.bones[bone as BoneName].position,
        start: start as unknown as Vec3,
        along,
        inverse: 1 / square,
        long: Math.sqrt(square),
      },
    ];
  }),
) as unknown as Record<PartName, Part>;

type Build = Omit<Physique, "height">;
interface Outline {
  /** Metres from the middle of each part to the outside of its clothes. */
  reach: Record<PartName, Float32Array>;
  widest: Record<PartName, number>;
}
const outlines = new WeakMap<Build, Outline>();
const outlineOf = (build: Build): Outline => {
  let known = outlines.get(build);
  if (!known) {
    const { heavy, lean, power } = build;
    const parts = Object.entries(OUTLINE.parts).map(([name, { reach }]) => {
      const metres = reach.usual.map(
        (usual, i) =>
          (usual + heavy * reach.heavy[i] + lean * reach.lean[i] + power * reach.power[i]) / 1000,
      );
      return [name, metres] as const;
    });
    known = {
      reach: Object.fromEntries(parts.map(([name, r]) => [name, Float32Array.from(r)])),
      widest: Object.fromEntries(parts.map(([name, r]) => [name, Math.max(...r)])),
    } as unknown as Outline;
    outlines.set(build, known);
  }
  return known;
};

/** A part of the body where it is now. */
interface Placed {
  part: Part;
  reach: Float32Array;
  at: Vec3;
  turn: Quat;
  back: Quat;
  mirrored: boolean;
  /** Protective gear worn on top, metres. */
  extra: number;
  /** A ball around all of it: its middle, and its radius squared. */
  middle: Vec3;
  within: number;
}

/** Metres over which a part starts to count, from its ends. */
const END = 0.04;
const ramp = (value: number, from: number, to: number) => clamp((value - from) / (to - from), 0, 1);

const found = { depth: 0, x: 0, y: 0, z: 0 };
/**
 * How far inside a part a point `thick` metres wide is, and the way out, left in `found`. Near the
 * middle every way out is as short, so there it goes toward `from`, the end of the arm it hangs on.
 */
const isInside = (placed: Placed, point: Vec3, thick: number, from: Vec3): boolean => {
  const { part, reach, at, turn, back, mirrored, extra } = placed;
  const [far0, far1, far2] = [
    point[0] - placed.middle[0],
    point[1] - placed.middle[1],
    point[2] - placed.middle[2],
  ];
  if (far0 * far0 + far1 * far1 + far2 * far2 > placed.within) return false;
  let [x, y, z] = rotate(back, sub(point, at));
  if (mirrored) x = -x;
  const { along } = part;
  x += part.bone[0] - part.start[0];
  y += part.bone[1] - part.start[1];
  z += part.bone[2] - part.start[2];
  const t = (x * along[0] + y * along[1] + z * along[2]) * part.inverse;
  if (t <= ABOVE || t >= BELOW) return false;
  const [dx, dy, dz] = [x - along[0] * t, y - along[1] * t, z - along[2] * t];
  const away = Math.hypot(dx, dy, dz);
  const row = ((t - ABOVE) / (BELOW - ABOVE)) * (ROWS - 1);
  const turned = ((Math.atan2(dz, dx) / (2 * Math.PI) + 1) % 1) * SECTORS;
  const [r, s] = [Math.min(ROWS - 2, Math.floor(row)), Math.floor(turned)];
  const [s0, s1] = [r * SECTORS + (s % SECTORS), r * SECTORS + ((s + 1) % SECTORS)];
  const above = lerp(reach[s0], reach[s1], turned - s);
  const below = lerp(reach[s0 + SECTORS], reach[s1 + SECTORS], turned - s);
  const depth = lerp(above, below, row - r) + extra + thick - away;
  if (depth <= 0 || away < 1e-6) return false;
  let out: Vec3 = [(mirrored ? -dx : dx) / away, dy / away, dz / away];
  const middle = 1 - smooth(away / (depth + away));
  if (middle > 0.01) {
    const axis: Vec3 = [mirrored ? -along[0] : along[0], along[1], along[2]];
    const hang = rotate(back, sub(from, point));
    const guide = addScaled(hang, axis, -dot(hang, axis) * part.inverse);
    out = normalize(addScaled(out, normalize(guide, out), 2 * middle), out);
  }
  out = rotate(turn, out);
  found.depth = depth * ramp(Math.min(t - ABOVE, BELOW - t) * part.long, 0, END);
  [found.x, found.y, found.z] = out;
  return true;
};

/** Protector and shin guards. */
const GEAR = 0.018;
/** More than any forearm adds to it, metres. */
const THICKEST = 0.07;

const placeBody = (pose: BodyPose, build: Build, geared: boolean): Placed[] => {
  const torso = solveTorso(pose, REST_SKELETON);
  const [low, middle, chest] = torso.spine;
  const { reach, widest } = outlineOf(build);
  const place = (name: PartName, at: Vec3, turn: Quat, mirrored = false): Placed => {
    const part = PARTS[name];
    const extra = geared && (name === "chest" || name === "calf") ? GEAR : 0;
    const half = addScaled(sub(part.start, part.bone), part.along, 0.5);
    return {
      part,
      middle: add(at, rotate(turn, mirrored ? [-half[0], half[1], half[2]] : half)),
      within: (part.long * 0.62) ** 2 + (widest[name] + extra + THICKEST) ** 2,
      reach: reach[name],
      at,
      turn,
      back: conjugate(turn),
      mirrored,
      extra,
    };
  };
  const first = add(pose.pelvis, rotate(torso.pelvis, boneOffset(REST_SKELETON, "spine_01")));
  const second = add(first, rotate(low, boneOffset(REST_SKELETON, "spine_02")));
  const placed = [
    place("hips", pose.pelvis, torso.pelvis),
    place("waist", second, middle),
    place("chest", torso.chestOrigin, chest),
  ];
  for (const side of SIDES) {
    const left = side === "l";
    const hip = add(pose.pelvis, rotate(torso.pelvis, boneOffset(REST_SKELETON, `thigh_${side}`)));
    const leg = solveLimb(
      REST_SKELETON,
      [`thigh_${side}`, `calf_${side}`, `foot_${side}`],
      hip,
      left ? pose.footL : pose.footR,
      left ? pose.kneeL : pose.kneeR,
    );
    const knee = add(hip, rotate(leg.upper, boneOffset(REST_SKELETON, `calf_${side}`)));
    placed.push(place("thigh", hip, leg.upper, !left), place("calf", knee, leg.lower, !left));
  }
  return placed;
};

export type HandWear = "bare" | "glove" | "mitt";
export interface Clothed {
  build: Build;
  glove: "none" | "field" | "mitt";
  throws: "L" | "R";
}
const wearOn = ({ glove, throws }: Clothed, side: Side): HandWear =>
  glove === "none" || (side === "l") !== (throws === "R")
    ? "bare"
    : glove === "mitt"
      ? "mitt"
      : "glove";

/** Where along a forearm to look, from the elbow, and how thick the arm is there. */
const FOREARM_AT = [
  [0.08, 0.055],
  [0.25, 0.06],
  [0.5, 0.05],
  [0.75, 0.037],
  [1, 0.03],
] as const;
/** A hand may press this far into cloth and flesh, metres. */
const PRESS = 0.006;
const ROUNDS = 8;
/** Farther than this no arm is moved, metres: past that a movement needs its own correction. */
const MOST = 0.35;

const KNUCKLES = REST_SKELETON.bones.fingers_l.position;
const WRIST = REST_SKELETON.bones.hand_l.position;
const CURL_AXIS = normalize(cross(REST_HANDS.l.direction, REST_HANDS.l.palm));

/** Points on the outside of a hand or glove from its wrist, turned as the hand is. */
const handPoints = (pose: BodyPose, side: Side, wear: HandWear): Vec3[] => {
  const left = side === "l";
  const { direction, palm } = REST_HANDS[side];
  const turn = alignFrame(
    direction,
    palm,
    left ? pose.handDirL : pose.handDirR,
    left ? pose.palmL : pose.palmR,
  );
  const curl = axisAngle(CURL_AXIS, clamp(left ? pose.gripL : pose.gripR, 0, 1) * 80 * DEG);
  const { solid, fingers } = OUTLINE.hands[wear];
  const knuckles = sub(KNUCKLES, WRIST);
  const all = [
    ...(solid as unknown as Vec3[]),
    ...(fingers as unknown as Vec3[]).map((p) => add(knuckles, rotate(curl, sub(p, knuckles)))),
  ];
  return all.map(([x, y, z]) => rotate(turn, [left ? x : -x, y, z]));
};

interface Arm {
  wrist: Vec3;
  pole: Vec3;
}

/** The nearest place for one arm where neither forearm nor hand is inside the body. */
const freeArm = (pose: BodyPose, side: Side, wear: HandWear, body: readonly Placed[]): Arm => {
  const left = side === "l";
  const torso = solveTorso(pose, REST_SKELETON);
  const points = handPoints(pose, side, wear);
  let wrist = left ? pose.handL : pose.handR;
  let pole = left ? pose.elbowL : pose.elbowR;
  for (let round = 0; round < ROUNDS; round++) {
    const shoulder = shoulderOf(torso, side, wrist);
    const { joint, end } = solveJoint(shoulder, wrist, pole, UPPER_ARM, FOREARM);
    // Ways out times depth cubed, over depths squared: a smooth maximum.
    const hand = [0, 0, 0];
    const elbow = [0, 0, 0];
    let [total, onArms] = [0, 0];
    const look = (point: Vec3, thick: number, share: number, onArm = false) => {
      for (const placed of body) {
        if (!isInside(placed, point, thick, onArm ? joint : end)) continue;
        const weight = found.depth ** 2;
        const push = found.depth * weight;
        hand[0] += found.x * push * share;
        hand[1] += found.y * push * share;
        hand[2] += found.z * push * share;
        total += weight;
        if (!onArm) continue;
        elbow[0] += found.x * push;
        elbow[1] += found.y * push;
        elbow[2] += found.z * push;
        onArms += weight;
      }
    };
    // An elbow swings out on its own while the arm is bent; a straight arm has to go as a whole.
    const straight = ramp(length(sub(end, shoulder)) / (UPPER_ARM + FOREARM), 0.7, 0.95);
    for (const [k, thick] of FOREARM_AT)
      look(
        addScaled(joint, sub(end, joint), k),
        thick - PRESS,
        lerp(Math.min(1, 0.4 + k), 1.4 - 0.4 * k, straight),
        true,
      );
    for (const point of points) look(add(end, point), wear === "bare" ? -PRESS : 0.012, 1);
    if (total < 1e-5) break;
    wrist = addScaled(wrist, hand as unknown as Vec3, 1 / total);
    // The elbow swings out about the line from shoulder to wrist.
    const middle = scale(add(shoulder, end), 0.5);
    pole = sub(addScaled(joint, elbow as unknown as Vec3, 1 / Math.max(onArms, 1e-9)), middle);
  }
  return { wrist, pole };
};

/** Wrists nearer than this belong together, on a bat or around a ball; from `APART` on, not. */
const [TOGETHER, APART] = [0.2, 0.32];

/** How far a pose's arms have to go to be out of the body. */
export interface ArmShift {
  handL: Vec3;
  handR: Vec3;
  elbowL: Vec3;
  elbowR: Vec3;
}

export const armShift = (pose: BodyPose, wearer: Clothed): ArmShift => {
  const body = placeBody(pose, wearer.build, wearer.glove === "mitt");
  const arms = {
    l: freeArm(pose, "l", wearOn(wearer, "l"), body),
    r: freeArm(pose, "r", wearOn(wearer, "r"), body),
  };
  const shift = { l: sub(arms.l.wrist, pose.handL), r: sub(arms.r.wrist, pose.handR) };
  const moved = length(shift.l) + length(shift.r);
  const pair = 1 - smooth(ramp(length(sub(pose.handL, pose.handR)), TOGETHER, APART));
  const both: Vec3 =
    moved > 1e-9
      ? scale(add(scale(shift.l, length(shift.l)), scale(shift.r, length(shift.r))), 1 / moved)
      : [0, 0, 0];
  const hand = (side: Side): Vec3 => {
    const own = addScaled(scale(shift[side], 1 - pair), both, pair);
    const far = length(own);
    return far > MOST ? scale(own, MOST / far) : own;
  };
  const elbow = (side: Side): Vec3 => {
    const was = normalize(side === "l" ? pose.elbowL : pose.elbowR);
    return sub(normalize(arms[side].pole, was), was);
  };
  return { handL: hand("l"), handR: hand("r"), elbowL: elbow("l"), elbowR: elbow("r") };
};

export const shiftArms = (pose: BodyPose, by: ArmShift): BodyPose => ({
  ...pose,
  handL: add(pose.handL, by.handL),
  handR: add(pose.handR, by.handR),
  elbowL: add(normalize(pose.elbowL), by.elbowL),
  elbowR: add(normalize(pose.elbowR), by.elbowR),
});
