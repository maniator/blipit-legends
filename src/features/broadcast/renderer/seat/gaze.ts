import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";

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
/** Eyes pay attention, but they are no telescope: whoever wants a closer look raises binoculars. */
const NARROWEST = 26;
const WIDEST = 54;
/** Someone who looks round by themselves sees about this much, up and down. */
export const LOOKING_ROUND = 42;
/** An upright phone sees more up and down, so that enough fits across. */
const UPRIGHT_WIDEST = 74;

/** Share of the picture, up from the bottom, that stays on the field while a ball is in the air. */
const FIELD_SHARE = 0.3;
/** How much of the half-picture a ball may drift sideways before the head must keep up. */
const LEASH = 0.45;
/** How far above the middle a ball may fly, as a share of the height. */
const BALL_REACH = 0.44;
/** Most of the width and of the height that the big screen fills when somebody looks at it. */
const SCREEN_SHARE = { across: 0.72, up: 0.86 };
/** It fills no wider view than this, for seats right beside it. */
const WIDEST_LENS = 80;

/** An upright phone is too narrow for the infield and a batter big enough to see, so it shows less. */
const CLOSE_HALF = 10;
/** Room beside the batter and the pitcher, as an angle. */
const ELBOW_ROOM = (4 * Math.PI) / 180;
/** How far the view moves up while something covers the lower half, as a share of the height. */
const COVERED = 0.3;
/** How far below the middle the players stand, as a share of the height: less empty grass. */
const LOWERED = 0.1;
export const BATTER: Vec3 = [0, 1, 0];
const PITCHER: Vec3 = [0, 1.2, -18.4];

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
const metresToDiamond = (eye: Vec3): number => Math.hypot(...DIAMOND.map((v, i) => eye[i] - v));
const degrees = (radians: number): number => (radians * 180) / Math.PI;

/** Pictures narrower than this are an upright phone's; with the browser's bars, almost square. */
const UPRIGHT = 1.05;
const widestFor = (aspect: number): number => (aspect < UPRIGHT ? UPRIGHT_WIDEST : WIDEST);

/** What the viewer's picture is like: `fov` before their own `zoom`. */
export interface Lens {
  fov: number;
  aspect: number;
  zoom: number;
}
const seenUp = ({ fov, zoom }: Lens): number => radians(zoomed(fov, zoom));
const seenAcross = (lens: Lens): number => 2 * Math.atan(Math.tan(seenUp(lens) / 2) * lens.aspect);

const within = (value: number, middle: number, reach: number): number =>
  middle + Math.min(reach, Math.max(-reach, value - middle));

/** How far from the middle the batter may end up when zooming in leaves no room for everything. */
const BATTER_REACH = 0.35;
const keepBatter = (eye: Vec3, gaze: Gaze, lens: Lens): Gaze => {
  const batter = gazeAt(eye, BATTER);
  return {
    yaw: batter.yaw + within(shortest(gaze.yaw - batter.yaw), 0, seenAcross(lens) * BATTER_REACH),
    pitch: within(gaze.pitch, batter.pitch, seenUp(lens) * BATTER_REACH),
  };
};

/**
 * Head and lens for a ball in the air. The field keeps the bottom of the picture, so a high fly
 * makes the view wider instead of filling it with sky, and the ball never gets away sideways.
 */
export const followBall = (eye: Vec3, ball: Vec3, lens: Lens): { gaze: Gaze; fov: number } => {
  const at = gazeAt(eye, ball);
  const below = gazeAt(eye, [ball[0], 0, ball[2]]).pitch;
  const wanted = degrees((at.pitch - below) / (0.94 - FIELD_SHARE));
  const fov = Math.min(widestFor(lens.aspect), Math.max(lens.fov, wanted));
  const lead = gazeAt(eye, spotToWatch(ball));
  const seen = seenUp({ ...lens, fov });
  const across = (seenAcross({ ...lens, fov }) / 2) * LEASH;
  const low = Math.min(lead.pitch, below + seen * (0.5 - FIELD_SHARE));
  const behind = shortest(lead.yaw - at.yaw);
  return {
    gaze: {
      yaw: at.yaw + within(behind, 0, across),
      // The field gives way when the lens cannot widen any further, or the viewer has zoomed in.
      pitch: Math.max(low, at.pitch - seen * BALL_REACH),
    },
    fov,
  };
};

/** Share of the half-picture that a ball may reach before the head has to hurry after it. */
const HURRY = 0.8;
/** Fastest a head hurries, in radians a second. */
const FASTEST = 4;

/** The head as it really is, moved just enough to keep the ball it follows in the picture. */
export const catchUp = (eye: Vec3, gaze: Gaze, ball: Vec3, lens: Lens & { dt: number }): Gaze => {
  const at = gazeAt(eye, ball);
  const limit = FASTEST * lens.dt;
  const toward = (off: number, seen: number): number =>
    within(within(off, 0, (seen / 2) * HURRY) - off, 0, limit);
  return {
    yaw: gaze.yaw + toward(shortest(gaze.yaw - at.yaw), seenAcross(lens)),
    pitch: gaze.pitch + toward(gaze.pitch - at.pitch, seenUp(lens)),
  };
};

/** Head and lens while everybody waits for a pitch. */
export const awaitPitch = (
  eye: Vec3,
  { aspect, zoom }: Pick<Lens, "aspect" | "zoom">,
): { gaze: Gaze; fov: number } => {
  const usual = lensFor(eye, aspect, 1);
  if (aspect >= UPRIGHT) {
    const gaze = gazeAt(eye, DIAMOND);
    return { gaze: keepBatter(eye, gaze, { fov: usual, aspect, zoom }), fov: usual };
  }
  const [batter, pitcher] = [gazeAt(eye, BATTER), gazeAt(eye, PITCHER)];
  const between = shortest(pitcher.yaw - batter.yaw);
  const half = Math.max(
    Math.abs(between) / 2 + ELBOW_ROOM,
    Math.atan(CLOSE_HALF / metresToDiamond(eye)),
  );
  const close = degrees(Math.atan(Math.tan(half) / aspect)) * 2;
  const fov = Math.min(usual, Math.max(NARROWEST, close));
  const lens = { fov, aspect, zoom };
  const pitch = (batter.pitch + pitcher.pitch) / 2 + seenUp(lens) * LOWERED;
  return { gaze: keepBatter(eye, { yaw: batter.yaw + between / 2, pitch }, lens), fov };
};

/** For a picture whose lower half is covered: the same view, moved up into the rest. */
export const aboveCover = (gaze: Gaze, lens: Lens, share = COVERED): Gaze => ({
  ...gaze,
  pitch: gaze.pitch - seenUp(lens) * share,
});
/** The same for the circle that binoculars show, which is as wide as an upright picture. */
export const aboveCoverInGlasses = (gaze: Gaze, lens: Lens): Gaze =>
  aboveCover(gaze, lens, Math.min(COVERED, lens.aspect * 0.33));

interface Board {
  centre: Vec3;
  width: number;
  height: number;
  facing: GroundPoint;
}

/**
 * Vertical lens angle that shows all of a big screen to somebody looking at its middle. Goes by its
 * corners, because from beside it the near edge looks much taller than the far one.
 */
export const lensForScreen = (eye: Vec3, board: Board, aspect: number): number => {
  const { centre, width, height, facing } = board;
  const middle = gazeAt(eye, centre);
  const tall = [-0.5, 0.5].flatMap((along) =>
    [-0.5, 0.5].map((up) => {
      const [x, y, z] = [
        centre[0] - facing[1] * width * along - eye[0],
        centre[1] + height * up - eye[1],
        centre[2] + facing[0] * width * along - eye[2],
      ];
      const turn = gazeAt([0, 0, 0], [x, 0, z]).yaw - middle.yaw;
      const level = Math.hypot(x, z);
      const [side, out] = [Math.sin(turn) * level, Math.cos(turn) * level];
      const depth = Math.max(0.1, out * Math.cos(middle.pitch) + y * Math.sin(middle.pitch));
      const rise = y * Math.cos(middle.pitch) - out * Math.sin(middle.pitch);
      return Math.max(
        Math.abs(side) / depth / SCREEN_SHARE.across / aspect,
        Math.abs(rise) / depth / SCREEN_SHARE.up,
      );
    }),
  );
  const fits = degrees(Math.atan(Math.max(...tall))) * 2;
  return Math.min(WIDEST_LENS, Math.max(NARROWEST, fits));
};

export const zoomed = (fov: number, zoom: number): number =>
  degrees(Math.atan(Math.tan(radians(fov) / 2) / zoom)) * 2;

/** Vertical lens angle in degrees. Far seats lean in a little; `zoom` is the viewer's own. */
export const lensFor = (eye: Vec3, aspect: number, zoom: number): number => {
  const half = HALF_FIELD / metresToDiamond(eye) / Math.min(1.6, aspect);
  const own = Math.min(widestFor(aspect), Math.max(NARROWEST, degrees(Math.atan(half)) * 2));
  return zoomed(own, zoom);
};
