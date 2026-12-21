import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { dugoutSpot } from "@feat/broadcast/field/geometry";
import type { ShotKind } from "@feat/broadcast/timeline/types";

/** Where one camera is, what it points at and how much it must keep in frame. */
export interface Framing {
  position: Vec3;
  target: Vec3;
  /** Metres that must fit at the target: width and height. */
  span: readonly [width: number, height: number];
}

export interface ShotContext {
  /** What the shot follows, already on the ground plane for actors. */
  subject: Vec3 | null;
  subjectYaw: number;
  /** Ball in the air or on the ground after contact. */
  ball: Vec3 | null;
  ballLive: boolean;
  battingTeam: 0 | 1;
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
const follow = (ball: Vec3, span: Framing["span"]): Pick<Framing, "target" | "span"> => {
  const height = Math.max(0, ball[1] - 3);
  const lift = 1 + Math.min(1, height / 28);
  return {
    target: [ball[0], Math.max(1.2, Math.min(ball[1], 3 + height * 0.42)), ball[2]],
    span: [span[0] * lift, span[1] * lift],
  };
};

type Frame = (context: ShotContext) => Framing;

const fixed =
  (position: Vec3, target: Vec3, span: Framing["span"]): Frame =>
  ({ ball, ballLive }) =>
    ballLive && ball ? { position, ...follow(ball, [20, 13]) } : { position, target, span };

const FRAMES: Record<ShotKind, Frame> = {
  center_field: fixed([-9, 9.5, -114], [0.2, 1.35, -5], [6.2, 5.4]),
  behind_plate: fixed([1.6, 3.6, 13.5], [0, 1.3, -14], [13, 9]),
  behind_pitcher: fixed([1.9, 2.6, -26.5], [0, 1.05, 0], [6.5, 4.6]),
  wide: () => ({ position: [-15, 13, 16.5], target: [2, 0, -22], span: [46, 26] }),
  overview: () => ({ position: [0, 36, 34], target: [0, 0, -42], span: [96, 60] }),
  batter_close: ({ subject, subjectYaw }) => {
    const at = subject ?? PLATE;
    return {
      position: [at[0] + Math.sin(subjectYaw) * 5.5, 1.7, at[2] + Math.cos(subjectYaw) * 5.5 - 5],
      target: above(at, 1.2),
      span: [2.6, 2.1],
    };
  },
  pitcher_close: ({ subject }) => {
    const at = subject ?? MOUND;
    return {
      position: [at[0] - 4.5, 1.9, at[2] + 9],
      target: above(at, 1.35),
      span: [2.6, 2.1],
    };
  },
  mound_visit: () => ({ position: [7, 2.3, -9], target: [0, 1.2, -17.8], span: [6, 4] }),
  infield_action: ({ subject }) => ({
    position: [0, 9, 15],
    ...follow(subject ?? MOUND, [13, 8]),
  }),
  outfield_track: ({ subject }) => ({
    position: [0, 13, 16.5],
    ...follow(subject ?? MOUND, [22, 14]),
  }),
  runner: ({ subject }) => ({
    position: [0, 6.5, 14.5],
    target: track(subject ?? PLATE),
    span: [6.5, 4],
  }),
  dugout: ({ battingTeam }) => {
    const [x, z] = dugoutSpot(battingTeam);
    return { position: [x * 0.35, 2.3, z - 9], target: [x, 1.2, z + 1], span: [8, 4.5] };
  },
  crowd: ({ battingTeam }) => {
    const [x, z]: GroundPoint = dugoutSpot(battingTeam);
    return { position: [x * 0.2, 3.2, z - 10], target: [x * 1.35, 4.6, z + 8], span: [11, 6] };
  },
};

export const frameShot = (kind: ShotKind, context: ShotContext): Framing => FRAMES[kind](context);

/** Vertical field of view that fits a span at a distance, whatever the screen's shape. */
export const fovFor = (span: Framing["span"], metres: number, aspect: number): number => {
  const height = Math.max(span[1], span[0] / aspect);
  const fov = (2 * Math.atan(height / 2 / Math.max(1, metres)) * 180) / Math.PI;
  return Math.min(72, Math.max(2.4, fov));
};
