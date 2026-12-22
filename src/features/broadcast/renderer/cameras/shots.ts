import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { dugoutSpot, HOME } from "@feat/broadcast/field/geometry";
import type { ShotKind } from "@feat/broadcast/timeline/types";

/** Where one camera is, what it points at and how much it must keep in frame. */
export interface Framing {
  position: Vec3;
  target: Vec3;
  /** Metres that must fit at the target: width and height. */
  span: readonly [width: number, height: number];
  /** Cutting off the sides would lose the point of the shot, even on an upright screen. */
  whole?: boolean;
}

export interface ShotContext {
  /** What the shot follows, already on the ground plane for actors. */
  subject: Vec3 | null;
  subjectYaw: number;
  /** The subject is somebody, not the ball. */
  person: boolean;
  /** Ball in the air or on the ground after contact. */
  ball: Vec3 | null;
  ballLive: boolean;
  /** Ground point the shot is about when it follows nobody. */
  focus: GroundPoint | null;
  battingTeam: 0 | 1;
  /** The screen is taller than it is wide. */
  upright: boolean;
}

const above = (p: Vec3, y: number): Vec3 => [p[0], y, p[2]];
const PLATE: Vec3 = [0, 1, 0];
const MOUND: Vec3 = [0, 1.2, -18.4];

/** Keeps a following shot from pointing below the grass or above the lights. */
const track = (p: Vec3, floor = 1.2): Vec3 => [p[0], Math.min(26, Math.max(floor, p[1])), p[2]];

/**
 * Follows a batted ball the way an operator does: tilting up only part of the way on high ones
 * and opening the lens, so the field and whoever is under the ball stay in the picture.
 */
const follow = (position: Vec3, ball: Vec3, span: Framing["span"]): Framing => {
  const height = Math.max(0, ball[1] - 3);
  const metres = Math.hypot(ball[0] - position[0], ball[2] - position[2]);
  // Never so steep that only sky is left.
  const highest = position[1] + metres * STEEPEST;
  const y = Math.max(1.2, Math.min(ball[1], 3 + height * 0.42, highest));
  // Only as wide as it takes to keep the ball inside the top of the picture.
  const lift = Math.min(2.4, Math.max(1, (2 * (ball[1] - y) + 3) / span[1]));
  return { position, target: [ball[0], y, ball[2]], span: [span[0] * lift, span[1] * lift] };
};
/** Rise over run of the highest a following camera looks. */
const STEEPEST = 0.14;

/** From the waist up on upright screens, where a whole body leaves the face tiny. */
const portrait = (at: Vec3, y: number, upright: boolean): Pick<Framing, "target" | "span"> =>
  upright
    ? { target: above(at, 1.42), span: [1.45, 1.4] }
    : { target: above(at, y), span: [2.6, 2.1] };

/** A following shot sized for the screen: tighter when upright, tighter still on a person. */
const chase = (
  position: Vec3,
  { subject, person, upright }: ShotContext,
  [width, height]: Framing["span"],
): Framing => {
  const k = (upright ? 0.8 : 1) * (person ? 0.75 : 1);
  return follow(position, subject ?? MOUND, [width * k, height * k]);
};

type Frame = (context: ShotContext) => Framing;

const fixed =
  (position: Vec3, target: Vec3, span: Framing["span"]): Frame =>
  ({ ball, ballLive }) =>
    ballLive && ball ? follow(position, ball, [18, 11]) : { position, target, span };

const FRAMES: Record<ShotKind, Frame> = {
  // From higher up, mound and plate stack one above the other and fill an upright screen.
  center_field: (context) =>
    context.upright
      ? fixed([-7.5, 15.5, -112], [0.15, 0.9, -6.5], [5.7, 5.4])(context)
      : fixed([-7.5, 9.5, -114], [0.2, 1.35, -5], [6.2, 5.4])(context),
  behind_plate: fixed([1.6, 3.6, 13.5], [0, 1.3, -14], [13, 9]),
  behind_pitcher: fixed([1.9, 2.6, -26.5], [0, 1.05, 0], [6.5, 4.6]),
  wide: () => ({ position: [-15, 13, 16.5], target: [2, 0, -22], span: [46, 26] }),
  overview: () => ({ position: [0, 36, 34], target: [0, 0, -42], span: [96, 60] }),
  batter_close: ({ subject, subjectYaw, upright }) => {
    const at = subject ?? PLATE;
    return {
      position: [at[0] + Math.sin(subjectYaw) * 5.5, 1.7, at[2] + Math.cos(subjectYaw) * 5.5 - 5],
      ...portrait(at, 1.2, upright),
    };
  },
  pitcher_close: ({ subject, upright }) => {
    const at = subject ?? MOUND;
    return {
      position: [at[0] - 4.5, 1.9, at[2] + 9],
      ...portrait(at, 1.35, upright),
    };
  },
  mound_visit: () => ({ position: [7, 2.3, -9], target: [0, 1.2, -17.8], span: [6, 4] }),
  infield_action: (context) => chase([0, 9, 15], context, [11.5, 7]),
  outfield_track: (context) => chase([0, 13, 16.5], context, [13, 8]),
  runner: ({ subject }) => ({
    position: [0, 6.5, 14.5],
    target: track(subject ?? PLATE),
    span: [6.5, 4],
  }),
  dugout: ({ battingTeam, upright }) => {
    const [x, z] = dugoutSpot(battingTeam);
    return {
      position: [x * 0.35, 2.3, z - 9],
      target: [x, upright ? 2.4 : 1.2, z + 1],
      span: [8, 4.5],
    };
  },
  outfield_high: (context) => chase([-17, 21, 27], context, [14, 8.5]),
  infield_high: (context) => chase([15.5, 12, 15], context, [12, 7.5]),
  first_base_side: () => ({ position: [16.5, 1.9, -6.5], target: [0, 1.15, -0.4], span: [4.6, 3] }),
  third_base_side: () => ({
    position: [-16.5, 1.9, -6.5],
    target: [0, 1.15, -0.4],
    span: [4.6, 3],
  }),
  pitcher_profile: ({ subject }) => {
    const at = subject ?? MOUND;
    return { position: [at[0] + 19, 2.2, at[2] + 9], target: above(at, 1.3), span: [3.4, 2.5] };
  },
  player_close: ({ subject, subjectYaw, upright }) => {
    const at = subject ?? MOUND;
    const a = subjectYaw + 0.45;
    return {
      position: [at[0] + Math.sin(a) * 9, 1.8, at[2] + Math.cos(a) * 9],
      ...portrait(at, 1.25, upright),
    };
  },
  face_close: ({ subject, subjectYaw }) => {
    const at = subject ?? MOUND;
    const a = subjectYaw + 0.35;
    return {
      position: [at[0] + Math.sin(a) * 8, 1.75, at[2] + Math.cos(a) * 8],
      target: above(at, 1.56),
      span: [1.15, 0.95],
    };
  },
  // From in front of the dugout, looking back at whoever comes down the line of teammates.
  greeting: ({ subject, focus }) => {
    const [x, z] = focus ?? HOME;
    const side = x < 0 ? -1 : 1;
    return {
      position: [x + side * 9, 2, z - 7],
      target: above(subject ?? [x, 0, z], 1.2),
      span: [7.2, 3.8],
    };
  },
  // From the infield grass, with the dugout and the stands behind the people.
  gathering: ({ subject, focus }) => {
    const [x, z] = focus ?? HOME;
    const side = x < 0 ? -1 : 1;
    const on: Vec3 = subject ?? [x, 0, z];
    return {
      position: [x - side * 11, 2.2, z - 9],
      target: above(on, 1.25),
      span: subject ? [5.6, 3.3] : [8.4, 4.4],
    };
  },
  // Upright screens have height to spare: fill it with stands and field instead of sky.
  scoreboard: ({ upright }) => ({
    position: [6, 7, -24],
    target: upright ? [-50, 10, -138] : [-45, 18, -138],
    span: [38, 27],
    whole: true,
  }),
  skyline: () => ({ position: [16, 37, 28], target: [-6, 12, -120], span: [118, 70] }),
  crowd: ({ battingTeam, focus }) => {
    if (focus) {
      const metres = Math.hypot(...focus);
      const back = Math.max(0.35, 1 - 24 / metres);
      return {
        position: [focus[0] * back, 3.4, focus[1] * back],
        target: [focus[0] * 1.12, 5.2, focus[1] * 1.12],
        span: [11, 6.4],
      };
    }
    const [x, z]: GroundPoint = dugoutSpot(battingTeam);
    return { position: [x * 0.2, 3.2, z - 10], target: [x * 1.35, 4.6, z + 8], span: [11, 6] };
  },
};

export const frameShot = (kind: ShotKind, context: ShotContext): Framing => FRAMES[kind](context);

/** Vertical field of view that fits a span at a distance, whatever the screen's shape. */
export const fovFor = (
  { span, whole }: Pick<Framing, "span" | "whole">,
  metres: number,
  aspect: number,
): number => {
  // Upright screens cannot fit a wide scene and still show people: keep to the heart of it.
  const width = whole ? span[0] : span[0] * Math.min(1, 0.32 + aspect * 0.68);
  const height = Math.max(span[1], width / aspect);
  const fov = (2 * Math.atan(height / 2 / Math.max(1, metres)) * 180) / Math.PI;
  return Math.min(72, Math.max(2.4, fov));
};
