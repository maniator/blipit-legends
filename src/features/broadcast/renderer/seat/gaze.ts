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
const EASE = 0.35;
/** Metres of field, either side of the middle, that a seat should take in by itself. */
const HALF_FIELD = 17;
const NARROWEST = 16;
const WIDEST = 54;
/** An upright phone sees more up and down, so that enough fits across. */
const UPRIGHT_WIDEST = 74;

/** Share of the picture, up from the bottom, that stays on the field while a ball is in the air. */
const FIELD_SHARE = 0.3;
/** How much of the half-picture a ball may drift sideways before the head must keep up. */
const LEASH = 0.45;
/** Share of the width that the big screen fills when somebody looks at it. */
const SCREEN_SHARE = 0.72;

export const spotToWatch = (ball: Vec3 | null): Vec3 =>
  ball ? (DIAMOND.map((v, i) => v + (ball[i] - v) * TOWARD_BALL) as unknown as Vec3) : DIAMOND;

export const gazeAt = (eye: Vec3, spot: Vec3): Gaze => {
  const [dx, dy, dz] = spot.map((v, i) => v - eye[i]);
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
};

const shortest = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

const share = (dt: number): number => 1 - Math.exp(-dt / EASE);

export const ease = (from: number, to: number, dt: number): number =>
  from + (to - from) * share(dt);

/** One step of a head turning toward `wanted`, the same at any frame rate. */
export const drift = (gaze: Gaze, wanted: Gaze, dt: number): Gaze => ({
  yaw: gaze.yaw + shortest(wanted.yaw - gaze.yaw) * share(dt),
  pitch: ease(gaze.pitch, wanted.pitch, dt),
});

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (radians: number): number => (radians * 180) / Math.PI;

const widestFor = (aspect: number): number => (aspect < 0.85 ? UPRIGHT_WIDEST : WIDEST);

/**
 * Head and lens for a ball in the air. The field keeps the bottom of the picture, so a high fly
 * makes the view wider instead of filling it with sky, and the ball never gets away sideways.
 */
export const followBall = (
  eye: Vec3,
  ball: Vec3,
  lens: { fov: number; aspect: number },
): { gaze: Gaze; fov: number } => {
  const at = gazeAt(eye, ball);
  const below = gazeAt(eye, [ball[0], 0, ball[2]]).pitch;
  const wanted = degrees((at.pitch - below) / (0.94 - FIELD_SHARE));
  const fov = Math.min(widestFor(lens.aspect), Math.max(lens.fov, wanted));
  const lead = gazeAt(eye, spotToWatch(ball));
  const across = Math.atan(Math.tan(radians(fov) / 2) * lens.aspect) * LEASH;
  const behind = shortest(lead.yaw - at.yaw);
  return {
    gaze: {
      yaw: at.yaw + Math.min(across, Math.max(-across, behind)),
      pitch: Math.min(lead.pitch, below + radians(fov) * (0.5 - FIELD_SHARE)),
    },
    fov,
  };
};

/** Vertical lens angle that shows `width` metres of screen from this far away. */
export const lensForScreen = (metres: number, width: number, aspect: number): number =>
  degrees(Math.atan(width / 2 / metres / SCREEN_SHARE / aspect)) * 2;

export const zoomed = (fov: number, zoom: number): number =>
  degrees(Math.atan(Math.tan(radians(fov) / 2) / zoom)) * 2;

/** Vertical lens angle in degrees. Far seats lean in a little; `zoom` is the viewer's own. */
export const lensFor = ([x, y, z]: Vec3, aspect: number, zoom: number): number => {
  const metres = Math.hypot(x - DIAMOND[0], y - DIAMOND[1], z - DIAMOND[2]);
  const half = HALF_FIELD / metres / Math.min(1.6, aspect);
  const own = Math.min(widestFor(aspect), Math.max(NARROWEST, degrees(Math.atan(half)) * 2));
  return zoomed(own, zoom);
};
