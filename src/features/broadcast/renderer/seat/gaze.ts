import type { Vec3 } from "@feat/broadcast/field/geometry";

/** Where a fan's eyes go. Plain functions, so that they can be checked without a picture. */

/** What they are looking at: the play, the big screen, or wherever they turned to. */
export type Attention = "play" | "screen" | "own";

export interface Gaze {
  yaw: number;
  pitch: number;
}

/** Between the mound and the plate, where everybody looks while they wait. */
const DIAMOND: Vec3 = [0, 1, -9];
/** Eyes lead toward the ball; the head goes most of the way, so the field stays in view. */
const TOWARD_BALL = 0.75;
/** Seconds for the head to cover most of the way to something new. */
const EASE = 0.45;
/** Metres of field, either side of the middle, that a seat should take in by itself. */
const HALF_FIELD = 24;
const NARROWEST = 24;
const WIDEST = 54;
/** An upright phone sees more up and down, so that enough fits across. */
const UPRIGHT_WIDEST = 74;

export const spotToWatch = (ball: Vec3 | null): Vec3 =>
  ball ? (DIAMOND.map((v, i) => v + (ball[i] - v) * TOWARD_BALL) as unknown as Vec3) : DIAMOND;

export const gazeAt = (eye: Vec3, spot: Vec3): Gaze => {
  const [dx, dy, dz] = spot.map((v, i) => v - eye[i]);
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
};

const shortest = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** One step of a head turning toward `wanted`, the same at any frame rate. */
export const drift = (gaze: Gaze, wanted: Gaze, dt: number): Gaze => {
  const share = 1 - Math.exp(-dt / EASE);
  return {
    yaw: gaze.yaw + shortest(wanted.yaw - gaze.yaw) * share,
    pitch: gaze.pitch + (wanted.pitch - gaze.pitch) * share,
  };
};

const degrees = (radians: number): number => (radians * 180) / Math.PI;

/** Vertical lens angle in degrees. Far seats lean in a little; `zoom` is the viewer's own. */
export const lensFor = ([x, y, z]: Vec3, aspect: number, zoom: number): number => {
  const metres = Math.hypot(x - DIAMOND[0], y - DIAMOND[1], z - DIAMOND[2]);
  const half = HALF_FIELD / metres / Math.min(1.6, aspect);
  const widest = aspect < 0.85 ? UPRIGHT_WIDEST : WIDEST;
  const own = Math.min(widest, Math.max(NARROWEST, degrees(Math.atan(half)) * 2));
  return degrees(Math.atan(Math.tan((own * Math.PI) / 360) / zoom)) * 2;
};
