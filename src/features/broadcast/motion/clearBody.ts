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
  /** Its axis here, and the farthest its outside is from it, gear included. */
  start: Vec3;
  axis: Vec3;
  widest: number;
}

/** Taken out once: these run for every point of every arm. */
const { atan2, floor, max, min, sqrt } = Math;
const TURN = 2 * Math.PI;
/** Metres over which a part starts to count, from its ends. */
const END = 0.04;
const ramp = (value: number, from: number, to: number) => clamp((value - from) / (to - from), 0, 1);

/** Whether anything inside a ball can touch a part at all. */
const isNear = ({ part, start, axis, widest }: Placed, point: Vec3, radius: number): boolean => {
  const px = point[0] - start[0];
  const py = point[1] - start[1];
  const pz = point[2] - start[2];
  const t = clamp((px * axis[0] + py * axis[1] + pz * axis[2]) * part.inverse, ABOVE, BELOW);
  const dx = px - axis[0] * t;
  const dy = py - axis[1] * t;
  const dz = pz - axis[2] * t;
  return dx * dx + dy * dy + dz * dz < (widest + radius) ** 2;
};

const found = { depth: 0, x: 0, y: 0, z: 0 };
/**
 * How far inside a part a point `thick` metres wide is, and the way out, left in `found`. Near the
 * middle every way out is as short, so there it goes toward `from`, the end of the arm it hangs on.
 */
const isInside = (placed: Placed, point: Vec3, thick: number, from: Vec3): boolean => {
  const { part, reach, at, turn, back, mirrored, extra } = placed;
  const { start, axis: runs, widest } = placed;
  const px = point[0] - start[0];
  const py = point[1] - start[1];
  const pz = point[2] - start[2];
  const t = (px * runs[0] + py * runs[1] + pz * runs[2]) * part.inverse;
  if (t <= ABOVE || t >= BELOW) return false;
  const fromAxis = px * px + py * py + pz * pz - (t * t) / part.inverse;
  if (fromAxis > (widest + max(thick, 0)) ** 2) return false;
  let [x, y, z] = rotate(back, sub(point, at));
  if (mirrored) x = -x;
  const { along } = part;
  x += part.bone[0] - part.start[0];
  y += part.bone[1] - part.start[1];
  z += part.bone[2] - part.start[2];
  const dx = x - along[0] * t;
  const dy = y - along[1] * t;
  const dz = z - along[2] * t;
  const away = sqrt(dx * dx + dy * dy + dz * dz);
  const row = ((t - ABOVE) / (BELOW - ABOVE)) * (ROWS - 1);
  const turned = ((atan2(dz, dx) / TURN + 1) % 1) * SECTORS;
  const r = min(ROWS - 2, floor(row));
  const s = floor(turned);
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
  found.depth = depth * ramp(min(t - ABOVE, BELOW - t) * part.long, 0, END);
  [found.x, found.y, found.z] = out;
  return true;
};

/** Protector and shin guards. */
const GEAR = 0.018;

type Torso = ReturnType<typeof solveTorso>;
const placeBody = (pose: BodyPose, torso: Torso, build: Build, geared: boolean): Placed[] => {
  const [low, middle, chest] = torso.spine;
  const { reach, widest } = outlineOf(build);
  const place = (name: PartName, at: Vec3, turn: Quat, mirrored = false): Placed => {
    const part = PARTS[name];
    const extra = geared && (name === "chest" || name === "calf") ? GEAR : 0;
    const here = ([x, y, z]: Vec3) => rotate(turn, [mirrored ? -x : x, y, z]);
    return {
      part,
      start: add(at, here(sub(part.start, part.bone))),
      axis: here(part.along),
      widest: widest[name] + extra,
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

const FINGERS = sub(REST_SKELETON.bones.fingers_l.position, REST_SKELETON.bones.hand_l.position);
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
  const all = [
    ...(solid as unknown as Vec3[]),
    ...(fingers as unknown as Vec3[]).map((p) => add(FINGERS, rotate(curl, sub(p, FINGERS)))),
  ];
  return all.map(([x, y, z]) => rotate(turn, [left ? x : -x, y, z]));
};

/** A hand's own ball: its middle, out from the wrist, and its reach however the fingers curl. */
const HAND_MIDDLE = 0.09;
const HAND_RADIUS = Object.fromEntries(
  Object.entries(OUTLINE.hands).map(([wear, { solid, fingers }]) => {
    const middle = scale(REST_HANDS.l.direction, HAND_MIDDLE);
    const far = (points: number[][], from: Vec3) =>
      max(0, ...points.map((p) => length(sub(p as unknown as Vec3, from))));
    const curled = length(sub(FINGERS, middle)) + far(fingers, FINGERS);
    return [wear, max(far(solid, middle), curled)];
  }),
) as Record<HandWear, number>;
const HAND_MARGIN = 0.012;
const THICKEST = max(...FOREARM_AT.map(([, thick]) => thick));

const ORIGIN: Vec3 = [0, 0, 0];
interface Arm {
  wrist: Vec3;
  pole: Vec3;
}

/** The nearest place for one arm where neither forearm nor hand is inside; null if it is fine. */
const freeArm = (
  pose: BodyPose,
  side: Side,
  wear: HandWear,
  torso: Torso,
  body: readonly Placed[],
): Arm | null => {
  const left = side === "l";
  const handDirection = normalize(left ? pose.handDirL : pose.handDirR);
  let points: Vec3[] | null = null;
  let wrist = left ? pose.handL : pose.handR;
  let pole = left ? pose.elbowL : pose.elbowR;
  for (let round = 0; round < ROUNDS; round++) {
    const shoulder = shoulderOf(torso, side, wrist);
    const { joint, end } = solveJoint(shoulder, wrist, pole, UPPER_ARM, FOREARM);
    // Ways out times depth cubed, over depths squared: a smooth maximum.
    const hand = [0, 0, 0];
    const elbow = [0, 0, 0];
    let [total, onArms] = [0, 0];
    const look = (point: Vec3, thick: number, share: number, near: Placed[], onArm = false) => {
      for (const placed of near) {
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
    const middleOfArm = addScaled(end, sub(joint, end), 0.5);
    const besideArm = body.filter((part) => isNear(part, middleOfArm, FOREARM / 2 + THICKEST));
    for (const [k, thick] of FOREARM_AT)
      look(
        addScaled(joint, sub(end, joint), k),
        thick - PRESS,
        lerp(min(1, 0.4 + k), 1.4 - 0.4 * k, straight),
        besideArm,
        true,
      );
    const middleOfHand = addScaled(end, handDirection, HAND_MIDDLE);
    const near = body.filter((part) => isNear(part, middleOfHand, HAND_RADIUS[wear] + HAND_MARGIN));
    if (near.length) {
      points ??= handPoints(pose, side, wear);
      for (const point of points)
        look(add(end, point), wear === "bare" ? -PRESS : HAND_MARGIN, 1, near);
    }
    if (total < 1e-5) {
      if (!round) return null;
      break;
    }
    wrist = addScaled(wrist, hand as unknown as Vec3, 1 / total);
    // The elbow swings out about the line from shoulder to wrist.
    const middle = scale(add(shoulder, end), 0.5);
    pole = sub(addScaled(joint, elbow as unknown as Vec3, 1 / max(onArms, 1e-9)), middle);
  }
  return { wrist, pole };
};

/** Wrists nearer than this belong together, on a bat or around a ball; from `APART` on, not. */
const [TOGETHER, APART] = [0.2, 0.32];

/**
 * How far a pose's arms have to go to be out of the body: twelve numbers, for the left and right
 * wrist and then the direction of the left and right elbow. They are seen from the hips, so that
 * they stay the same when one movement hands over to the next and the body's own frame turns.
 */
export type ArmShift = Float64Array;
export const UNMOVED: ArmShift = new Float64Array(12);

const aboutUp = (yaw: number): Quat => axisAngle([0, 1, 0], yaw);

export const armShift = (pose: BodyPose, wearer: Clothed): ArmShift => {
  const torso = solveTorso(pose, REST_SKELETON);
  const body = placeBody(pose, torso, wearer.build, wearer.glove === "mitt");
  const left = freeArm(pose, "l", wearOn(wearer, "l"), torso, body);
  const right = freeArm(pose, "r", wearOn(wearer, "r"), torso, body);
  if (!left && !right) return UNMOVED;
  const goL = left ? sub(left.wrist, pose.handL) : ORIGIN;
  const goR = right ? sub(right.wrist, pose.handR) : ORIGIN;
  const [farL, farR] = [length(goL), length(goR)];
  const pair = 1 - smooth(ramp(length(sub(pose.handL, pose.handR)), TOGETHER, APART));
  const both =
    farL + farR > 1e-9 ? scale(add(scale(goL, farL), scale(goR, farR)), 1 / (farL + farR)) : ORIGIN;
  const hand = (go: Vec3): Vec3 => {
    const own = addScaled(scale(go, 1 - pair), both, pair);
    const far = length(own);
    return far > MOST ? scale(own, MOST / far) : own;
  };
  const elbow = (arm: Arm | null, pole: Vec3): Vec3 => {
    const was = normalize(pole);
    return arm ? sub(normalize(arm.pole, was), was) : ORIGIN;
  };
  const shift = new Float64Array(12);
  const toHips = aboutUp(-pose.pelvisRot[0]);
  const ways = [hand(goL), hand(goR), elbow(left, pose.elbowL), elbow(right, pose.elbowR)];
  ways.forEach((way, i) => shift.set(rotate(toHips, way), 3 * i));
  return shift;
};

export const shiftArms = (pose: BodyPose, by: ArmShift): BodyPose => {
  if (by === UNMOVED) return pose;
  const fromHips = aboutUp(pose.pelvisRot[0]);
  const at = (i: number): Vec3 => rotate(fromHips, [by[i], by[i + 1], by[i + 2]]);
  return {
    ...pose,
    handL: add(pose.handL, at(0)),
    handR: add(pose.handR, at(3)),
    elbowL: add(normalize(pose.elbowL), at(6)),
    elbowR: add(normalize(pose.elbowR), at(9)),
  };
};
