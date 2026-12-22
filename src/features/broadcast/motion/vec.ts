import type { Vec3 } from "@feat/broadcast/field/geometry";

import type { Quat } from "./types";

/** Small vector and quaternion helpers so motion stays free of three.js. */

export const DEG = Math.PI / 180;
/** Taken out once: these run millions of times, and looking up `Math` each time is slow in tests. */
const { abs, asin, atan2, cos, hypot, sin, sqrt } = Math;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const addScaled = (a: Vec3, b: Vec3, k: number): Vec3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const normalize = (a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 => {
  const len = length(a);
  return len < 1e-9 ? fallback : [a[0] / len, a[1] / len, a[2] / len];
};
export const mix = (a: Vec3, b: Vec3, w: number): Vec3 => [
  a[0] + (b[0] - a[0]) * w,
  a[1] + (b[1] - a[1]) * w,
  a[2] + (b[2] - a[2]) * w,
];
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, w: number): number => a + (b - a) * w;
export const smooth = (x: number): number => {
  const k = clamp(x, 0, 1);
  return k * k * k * (k * (k * 6 - 15) + 10);
};

/** The part of `a` at right angles to the unit vector `axis`. */
export const reject = (a: Vec3, axis: Vec3): Vec3 => addScaled(a, axis, -dot(a, axis));
/** Any unit vector at right angles to the unit vector `axis`. */
export const perpendicular = (axis: Vec3): Vec3 =>
  normalize(reject(abs(axis[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], axis));

export const IDENTITY: Quat = [0, 0, 0, 1];

export const multiply = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const conjugate = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export const rotate = (q: Quat, v: Vec3): Vec3 => {
  const u: Vec3 = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  return add(addScaled(v, t, q[3]), cross(u, t));
};
export const axisAngle = (axis: Vec3, angle: number): Quat => {
  const s = sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, cos(angle / 2)];
};

/** Yaw about y, then pitch about x, then roll about z (R = Ry · Rx · Rz). */
export const fromYawPitchRoll = ([yaw, pitch, roll]: Vec3): Quat =>
  multiply(
    multiply(axisAngle([0, 1, 0], yaw), axisAngle([1, 0, 0], pitch)),
    axisAngle([0, 0, 1], roll),
  );
export const toYawPitchRoll = (q: Quat): Vec3 => {
  const forward = rotate(q, [0, 0, 1]);
  const right = rotate(q, [1, 0, 0]);
  const up = rotate(q, [0, 1, 0]);
  return [atan2(forward[0], forward[2]), asin(clamp(-forward[1], -1, 1)), atan2(right[1], up[1])];
};

/** Fraction `w` of the rotation `q`, about the same axis. */
export const fraction = (q: Quat, w: number): Quat => {
  const s = q[3] < 0 ? -1 : 1;
  const sinHalf = hypot(q[0], q[1], q[2]);
  if (sinHalf < 1e-9) return IDENTITY;
  const half = atan2(sinHalf, q[3] * s) * w;
  const k = (s * sin(half)) / sinHalf;
  return [q[0] * k, q[1] * k, q[2] * k, cos(half)];
};
export const slerp = (a: Quat, b: Quat, w: number): Quat =>
  multiply(a, fraction(multiply(conjugate(a), b), w));

/** Rotation whose columns are the orthonormal frame x, y, z. */
export const fromBasis = (x: Vec3, y: Vec3, z: Vec3): Quat => {
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const s = sqrt(trace + 1) * 2;
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = sqrt(1 + x[0] - y[1] - z[2]) * 2;
    return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = sqrt(1 + y[1] - x[0] - z[2]) * 2;
    return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};

/** Rotation taking the frame (dir, side) to (toDir, toSide); sides are orthogonalized. */
export const alignFrame = (dir: Vec3, side: Vec3, toDir: Vec3, toSide: Vec3): Quat => {
  const basis = (d: Vec3, s: Vec3): Quat => {
    const x = normalize(d);
    const y = normalize(reject(s, x), perpendicular(x));
    return fromBasis(x, y, cross(x, y));
  };
  return multiply(basis(toDir, toSide), conjugate(basis(dir, side)));
};
