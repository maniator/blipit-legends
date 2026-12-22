import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { Physique } from "@feat/broadcast/timeline/physique";

import OUTLINE from "./bodyOutline.json";
import { boneOffset, REST_SKELETON, SIDES } from "./skeleton";
import { solveLimb, solveTorso } from "./solver";
import type { BodyPose, BoneName, Quat } from "./types";
import { add, addScaled, clamp, conjugate, dot, lerp, normalize, rotate, smooth, sub } from "./vec";

/** The outside of someone's clothed body where it is now, for `clearBody.ts`. */

/** Body parts by the bone that carries them; the right leg is the left one mirrored. */
type PartName = keyof typeof OUTLINE.parts;
interface Part {
  bone: Vec3;
  start: Vec3;
  along: Vec3;
  /** One over the squared length of `along`. */
  inverse: number;
  long: number;
  /** Where along the axis it stops. */
  end: number;
}
const { ROWS, SECTORS, ABOVE, BELOW } = OUTLINE;
/**
 * The chest was measured up to the collar. Somebody who bends over the plate brings an elbow a
 * little past it, to the shoulders, which are about as thick there.
 */
const SHOULDERS = 1.3;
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
        end: name === "chest" ? SHOULDERS : BELOW,
      },
    ];
  }),
) as unknown as Record<PartName, Part>;

export type Build = Omit<Physique, "height">;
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
export interface Placed {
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
export const ramp = (value: number, from: number, to: number) =>
  clamp((value - from) / (to - from), 0, 1);

/** Whether anything inside a ball can touch a part at all. */
export const isNear = (
  { part, start, axis, widest }: Placed,
  point: Vec3,
  radius: number,
): boolean => {
  const px = point[0] - start[0];
  const py = point[1] - start[1];
  const pz = point[2] - start[2];
  const t = clamp((px * axis[0] + py * axis[1] + pz * axis[2]) * part.inverse, ABOVE, part.end);
  const dx = px - axis[0] * t;
  const dy = py - axis[1] * t;
  const dz = pz - axis[2] * t;
  return dx * dx + dy * dy + dz * dz < (widest + radius) ** 2;
};

export const found = { depth: 0, x: 0, y: 0, z: 0 };
/**
 * How far inside a part a point `thick` metres wide is, and the way out, left in `found`. Near the
 * middle every way out is as short, so there it goes toward `from`, the end of the arm it hangs on.
 */
export const isInside = (placed: Placed, point: Vec3, thick: number, from: Vec3): boolean => {
  const { part, reach, at, turn, back, mirrored, extra } = placed;
  const { start, axis: runs, widest } = placed;
  const px = point[0] - start[0];
  const py = point[1] - start[1];
  const pz = point[2] - start[2];
  const t = (px * runs[0] + py * runs[1] + pz * runs[2]) * part.inverse;
  if (t <= ABOVE || t >= part.end) return false;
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
  const row = ((min(t, BELOW) - ABOVE) / (BELOW - ABOVE)) * (ROWS - 1);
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
  found.depth = depth * ramp(min(t - ABOVE, part.end - t) * part.long, 0, END);
  [found.x, found.y, found.z] = out;
  return true;
};

/** Protector and shin guards. */
const GEAR = 0.018;

export type Torso = ReturnType<typeof solveTorso>;
export const placeBody = (
  pose: BodyPose,
  torso: Torso,
  build: Build,
  geared: boolean,
): Placed[] => {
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
