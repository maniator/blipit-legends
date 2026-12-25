import { PEN, penPoint } from "../../field/bullpen";
import type { GroundPoint, Vec3 } from "../../field/geometry";
import { dugoutSpot, HOME } from "../../field/geometry";
import { groundHeight } from "../../field/ground";
import { CONTACT_Z } from "../../field/strikeZone";
import type { FigureSize, ShotKind } from "../../timeline/types";
import type { Station } from "./stations";
import { CAMERAS, STATIONS } from "./stations";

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
  /** Metres the subject's hips are off the ground: less when crouching or sitting. */
  hips?: number;
  /** Ball in the air or on the ground after contact. */
  ball: Vec3 | null;
  ballLive: boolean;
  /** Ground point the shot is about when it follows nobody. */
  focus: GroundPoint | null;
  /** Where a replayed pitch crosses the plate, metres toward first base from its middle. */
  pitchX?: number;
  battingTeam: 0 | 1;
  /** The screen is taller than it is wide. */
  upright: boolean;
  /** Which of the park's cameras has the shot; its usual one when left out. */
  station?: Station;
  size?: FigureSize;
  /** 1 as a shot that closes in begins, 0 once it has. */
  opening?: number;
}

const above = (p: Vec3, y: number): Vec3 => [p[0], y, p[2]];
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const PLATE: Vec3 = [0, 1, 0];
const MOUND: Vec3 = [0, 1.2, -18.4];

/** Rise over run, above its own height, of the highest thing a following camera shows. */
const STEEPEST = 0.045;
/** Hips of someone standing up straight, metres. */
const STANDING = 0.95;

/**
 * Follows a batted ball the way an operator does: tilting up only part of the way on high ones
 * and opening the lens, so the field and whoever is under the ball stay in the picture.
 */
const follow = (position: Vec3, ball: Vec3, span: Framing["span"]): Framing => {
  const metres = Math.hypot(ball[0] - position[0], ball[2] - position[2]);
  const eased = Math.min(ball[1], 3 + Math.max(0, ball[1] - 3) * 0.42);
  // Only as wide as it takes to keep the ball inside the top of the picture.
  const lift = Math.min(2.6, Math.max(1, (2 * (ball[1] - eased) + 3) / span[1]));
  const tall = span[1] * lift;
  // Never so steep that sky fills the picture and nobody is left in it.
  const highest = position[1] + metres * STEEPEST - tall / 2;
  const y = Math.max(1.2, Math.min(eased, highest));
  return { position, target: [ball[0], y, ball[2]], span: [span[0] * lift, tall] };
};

/** Picture height and height of its middle, in metres, for a standing person. */
const FIGURES: Record<FigureSize, readonly [tall: number, middle: number]> = {
  full: [2.6, 1.05],
  waist: [1.4, 1.36],
  face: [0.86, 1.6],
};
/** Upright screens show less to the sides, so everything can come closer. */
const UPRIGHT_FIGURES: typeof FIGURES = {
  full: [2.5, 1.05],
  waist: [1.35, 1.38],
  face: [1.14, 1.46],
};

/** One person through a long lens, with a little more room on the side they look toward. */
const figure = (
  usual: Station,
  context: ShotContext,
  { size = "waist", nobody = MOUND }: { size?: FigureSize; nobody?: Vec3 } = {},
): Framing => {
  const { subject, subjectYaw, upright, hips = STANDING, opening = 0 } = context;
  const position = STATIONS[context.station ?? usual];
  const at = subject ?? nobody;
  const sizes = upright ? UPRIGHT_FIGURES : FIGURES;
  const [tall, middle] = sizes[context.size ?? size];
  const [wideTall, wideMiddle] = sizes.full;
  const height = tall * (wideTall / tall) ** opening;
  // Crouching and sitting bring the head down by more than the hips, relative to the ground.
  const down = Math.max(0, STANDING - hips) * 1.05;
  // A pitcher stands ten inches above everybody else.
  const y = groundHeight(at[0], at[2]) + mix(middle, wideMiddle, opening) - down;
  // Room to look into, along the picture and never toward the camera.
  const [dx, dz] = [at[0] - position[0], at[2] - position[2]];
  const metres = Math.hypot(dx, dz);
  const [rx, rz] = [-dz / metres, dx / metres];
  const looks = Math.sin(subjectYaw) * rx + Math.cos(subjectYaw) * rz;
  const room = looks * Math.min(height, FIGURES.waist[0]) * (upright ? 0.04 : 0.12);
  return {
    position,
    target: [at[0] + rx * room, Math.max(0.5, y), at[2] + rz * room],
    span: [height * 1.2, height],
  };
};

/** Follows a play, sized for the screen: tighter when upright, tighter still on a person. */
const chase = (
  usual: Station,
  { subject, person, upright, station }: ShotContext,
  [width, height]: Framing["span"],
  closer = 0.62,
): Framing => {
  const k = (upright ? 0.85 : 1) * (person ? closer : 1);
  return follow(STATIONS[station ?? usual], subject ?? MOUND, [width * k, height * k]);
};

/** Seats or a dugout from across the field. */
const across = (usual: Station, station: Station | undefined): Vec3 => STATIONS[station ?? usual];

type Frame = (context: ShotContext) => Framing;

const fixed =
  (position: Vec3, target: Vec3, span: Framing["span"]): Frame =>
  ({ ball, ballLive }) =>
    ballLive && ball ? follow(position, ball, [18, 11]) : { position, target, span };

/** Mound at the lower left, plate to the right of the middle, nobody's feet cut off. */
const pitching: Frame = (context) => {
  const { upright, opening = 0, ball, ballLive } = context;
  // From higher up, mound and plate stack one above the other and fill an upright screen.
  const [x, y, z] = STATIONS.center;
  const position: Vec3 = upright ? [x, y + 6, z + 2] : [x, y, z];
  if (ballLive && ball) return follow(position, ball, [18, 11]);
  const target: Vec3 = upright ? [0.15, 0.9, -6.5] : [0.25, 1.12, -4.6];
  const span: Framing["span"] = upright ? [5, 5.2] : [5.6, 4.35];
  const k = 1.75 ** opening;
  return { position, target, span: [span[0] * k, span[1] * k] };
};

/** How close a play at a base is seen while its umpire makes the call. */
const WITH_UMPIRE = 0.88;

/** Metres of air beside the ball at the edge of the picture. */
const BESIDE_BALL = 0.14;

/**
 * Zone, hitter and ball close up, tall enough for pitches in the dirt and over the head. A phone
 * is too narrow for the zone in the middle and the hitter beside it, so they share the picture,
 * which gets wider for a pitch far off the other side.
 */
const plateZone: Frame = ({ upright, focus, pitchX = 0 }) => {
  const position = STATIONS.low_center;
  if (!upright) return { position, target: [0, 0.88, CONTACT_Z], span: [2.8, 1.7] };
  const [width, height] = [1.6, 2.1];
  const hitter = focus?.[0] ?? 0;
  const middle = hitter * 0.32;
  const away = -Math.sign(hitter);
  const more = Math.max(0, pitchX * away + BESIDE_BALL - (middle * away + width / 2));
  const target: Vec3 = [middle + (away * more) / 2, 0.75, CONTACT_Z];
  return { position, target, span: [width + more, height], whole: true };
};

const FRAMES: Record<ShotKind, Frame> = {
  center_field: pitching,
  plate_zone: plateZone,
  behind_plate: fixed([1.6, 3.6, 13.5], [0, 1.3, -14], [13, 9]),
  behind_pitcher: fixed([1.9, 2.6, -26.5], [0, 1.05, 0], [6.5, 4.6]),
  wide: () => ({ position: [-9, 20, 36.5], target: [1.5, 0, -24], span: [46, 25] }),
  overview: () => ({ position: [0, 36, 34], target: [0, 0, -42], span: [96, 60] }),
  batter_close: (context) => figure("low_first", context, { nobody: PLATE }),
  pitcher_close: (context) => figure("low_home", context),
  // Toward whoever is just leaving the mound or getting there, and otherwise the mound itself.
  mound_visit: ({ station, subject }) => {
    const [dx, dz] = subject ? [subject[0], subject[2] + 17.8] : [0, 0];
    const near = Math.min(1, Math.max(0, (10 - Math.hypot(dx, dz)) / 5));
    return {
      position: STATIONS[station ?? "low_third"],
      target: [dx * near, 1.25, dz * near - 17.8],
      span: [5.4, 3.4],
    };
  },
  // Down the length of the pen, over the bench: whoever throws, the gate behind them and the park.
  bullpen: ({ focus, subject }) => {
    const team = (focus?.[0] ?? 0) < 0 ? 0 : 1;
    const [x, z] = penPoint(team, { along: -3, out: 7.9 });
    const [mx, mz] = penPoint(team, { along: PEN.rubber - 0.6, out: 3.6 });
    const away = subject && Math.hypot(subject[0] - mx, subject[2] - mz) < 7;
    const [tx, tz] = away ? [mix(mx, subject[0], 0.7), mix(mz, subject[2], 0.7)] : [mx, mz];
    return { position: [x, 3.1, z], target: [tx, 1.15, tz], span: [6.6, 3.9] };
  },
  // For a call at a base the umpire has to fit in beside the bag, on a phone too.
  infield_action: (context) =>
    chase("high_home", context, [13, 8], context.size === "full" ? WITH_UMPIRE : undefined),
  outfield_track: (context) => chase("high_home", context, [15, 9]),
  runner: (context) => {
    const { subject, upright, station } = context;
    const at = subject ?? PLATE;
    const height = upright ? 3 : 3.3;
    return {
      position: STATIONS[station ?? "low_first"],
      target: above(at, 1.1),
      span: [height * 1.4, height],
    };
  },
  dugout: ({ battingTeam, upright, station, focus }) => {
    const [x, z] = focus ?? dugoutSpot(battingTeam);
    const out = Math.sign(x);
    return {
      position: across(battingTeam ? "low_third" : "low_first", station),
      target: [x + out * 0.7, upright ? 1.5 : 1.25, z + 0.7],
      span: [6, 3.2],
    };
  },
  outfield_high: (context) => chase("high_first", context, [15, 9]),
  // On a person it is the replay of a play at a base, where the tag has to be seen.
  infield_high: (context) => {
    const { size, upright, focus, subject } = context;
    if (size !== "full") return chase("high_first", context, [13, 8], 0.46);
    if (!upright || !focus) return chase("high_first", context, [13, 8], WITH_UMPIRE);
    // A phone is too narrow for the bag in the middle and the umpire beside it.
    const aim: Vec3 = [focus[0], subject?.[1] ?? 1, focus[1]];
    return chase("high_first", { ...context, subject: aim }, [13, 8], 1);
  },
  first_base_side: () => ({
    position: STATIONS.low_first,
    target: [0, 1.15, 0.5],
    span: [4.6, 2.9],
  }),
  third_base_side: () => ({
    position: STATIONS.low_third,
    target: [0, 1.15, 0.5],
    span: [4.6, 2.9],
  }),
  pitcher_profile: (context) => figure("low_first", context, { size: "full" }),
  player_close: (context) => figure("low_home", context),
  face_close: (context) => figure("low_home", context, { size: "face" }),
  // People celebrating at a base or in front of a dugout, or one of them, from across the field.
  gathering: ({ subject, focus, station }) => {
    const [x, z] = focus ?? HOME;
    return {
      position: across(x < 0 ? "low_first" : "low_third", station),
      target: above(subject ?? [x, 0, z], 1.25),
      span: subject ? [5.6, 3.3] : [8.4, 4.4],
    };
  },
  // Whoever comes down a line of teammates.
  greeting: ({ subject, focus, station }) => {
    const [x, z] = focus ?? HOME;
    return {
      position: across(x < 0 ? "low_first" : "low_third", station),
      target: above(subject ?? [x, 0, z], 1.2),
      span: [7.2, 3.8],
    };
  },
  // Upright screens have height to spare: fill it with stands and field instead of sky.
  scoreboard: ({ upright }) => ({
    position: STATIONS.high_home,
    target: upright ? [-47, 12, -131.5] : [-47, 18.5, -131.5],
    span: [38, 27],
    whole: true,
  }),
  skyline: () => ({ position: [16, 37, 28], target: [-6, 12, -120], span: [118, 70] }),
  crowd: ({ battingTeam, focus, station }) => {
    const [x, z] = focus ?? dugoutSpot(battingTeam);
    return {
      position: across("high_home", station),
      // Above the wall and the dugout roofs, so that people fill the picture.
      target: [x * 1.12, 5.3, z * 1.12],
      span: [8.5, 4.8],
    };
  },
  // The runner's lead on the right, the pitcher looking over on the left.
  holding_runner: ({ subject }) => ({
    position: STATIONS.low_third,
    target: [((subject ?? MOUND)[0] + 1) / 2, 1.3, ((subject ?? MOUND)[2] - 18) / 2],
    span: [7.4, 3.6],
    whole: true,
  }),
  throwing_line: ({ focus, upright }) => {
    const [x, z] = focus ?? [MOUND[0], MOUND[2]];
    return {
      position: STATIONS[x < 0 ? "low_third" : "low_first"],
      target: [x, upright ? 1.7 : 1.35, z],
      span: upright ? [6, 5] : [8.6, 4.5],
    };
  },
};

export const frameShot = (kind: ShotKind, context: ShotContext): Framing => FRAMES[kind](context);

/** The usual camera for a picture when nobody has cast it. */
export const usualStation = (kind: ShotKind): Station | undefined => CAMERAS[kind]?.[0];

/** The longest box lenses show less than half a degree; this is as long as ours go. */
const LONGEST = 0.45;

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
  return Math.min(72, Math.max(LONGEST, fov));
};
