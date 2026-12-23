import type { GroundPoint, Vec3 } from "../field/geometry";
import { BASES, HOME } from "../field/geometry";
import { groundHeight } from "../field/ground";
import type { ArmShift, Footfall, Touch } from "../motion";
import {
  applyFootwork,
  applyPushOff,
  applyReach,
  armShift,
  ballPoint,
  batInFist,
  borrowArm,
  closeOnBat,
  easeLegs,
  footworkSeconds,
  getMotionInfo,
  needsSteps,
  placeBatArm,
  planMotionSteps,
  reachWithArm,
  sampleMotion,
  shiftArms,
  UNMOVED,
} from "../motion";
import { solePoint } from "../motion/reach";
import type { Side } from "../motion/skeleton";
import type { BodyPose, MotionName } from "../motion/types";
import type { Quat } from "../motion/types";
import { axisAngle, cross, fromBasis, multiply, normalize, reject } from "../motion/vec";
import { flightPosition, rolled } from "./ballistics";
import { blendPoses, movePose } from "./poseBlend";
import type {
  ActorSegment,
  ActorTrack,
  BallSegment,
  PlayScript,
  ReachConstraint,
  PitchGrip,
} from "./types";

/** Pure sampling of a play script: the same time always gives the same frame. */

const BLEND_SECONDS = 0.22;

/** Motions moved by the path; every other motion carries its own displacement. */
const LOCOMOTION: ReadonlySet<MotionName> = new Set([
  "walk",
  "jog",
  "run",
  "bat_walk",
  "walk_greet",
  "field_catch_run",
]);
export const isLocomotion = (motion: MotionName): boolean => LOCOMOTION.has(motion);

export interface Root {
  at: GroundPoint;
  yaw: number;
  speed: number;
  travelled: number;
}

export const turnBy = (from: number, to: number, k: number): number => {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * k;
};

const travelTables = new WeakMap<ActorTrack, number[]>();
const travelTable = (track: ActorTrack): number[] => {
  let table = travelTables.get(track);
  if (!table) {
    let total = 0;
    table = track.path.map((key, i) => {
      if (i > 0) {
        const prev = track.path[i - 1].at;
        total += Math.hypot(key.at[0] - prev[0], key.at[1] - prev[1]);
      }
      return total;
    });
    travelTables.set(track, table);
  }
  return table;
};

export const sampleRoot = (track: ActorTrack, t: number): Root => {
  const { path } = track;
  const table = travelTable(track);
  const last = path.length - 1;
  if (t <= path[0].t) return { at: path[0].at, yaw: path[0].yaw ?? 0, speed: 0, travelled: 0 };
  if (t >= path[last].t)
    return { at: path[last].at, yaw: path[last].yaw ?? 0, speed: 0, travelled: table[last] };
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = path[lo];
  const b = path[hi];
  const span = Math.max(1e-6, b.t - a.t);
  const k = (t - a.t) / span;
  return {
    at: [a.at[0] + (b.at[0] - a.at[0]) * k, a.at[1] + (b.at[1] - a.at[1]) * k],
    yaw: turnBy(a.yaw ?? 0, b.yaw ?? a.yaw ?? 0, k),
    speed: (table[hi] - table[lo]) / span,
    travelled: table[lo] + (table[hi] - table[lo]) * k,
  };
};

export const toWorld = (root: Root, scale: number, p: Vec3): Vec3 => {
  const c = Math.cos(root.yaw);
  const s = Math.sin(root.yaw);
  const [x, y, z] = [p[0] * scale, groundHeight(...root.at) + p[1] * scale, p[2] * scale];
  return [root.at[0] + x * c + z * s, y, root.at[1] - x * s + z * c];
};

export const toLocal = (root: Root, scale: number, p: Vec3): Vec3 => {
  const c = Math.cos(root.yaw);
  const s = Math.sin(root.yaw);
  const dx = p[0] - root.at[0];
  const dz = p[2] - root.at[1];
  return [
    (dx * c - dz * s) / scale,
    (p[1] - groundHeight(...root.at)) / scale,
    (dx * s + dz * c) / scale,
  ];
};

const segmentIndex = (segments: ActorSegment[], t: number): number => {
  let i = 0;
  while (i < segments.length - 1 && segments[i + 1].t0 <= t) i++;
  return i;
};

/** Gaits that are one and the same at a given speed, so a change of name is not a change of step. */
const RUNS = new Set<MotionName>(["jog", "run", "field_catch_run"]);
/** Starts that end in the stride a run begins with, and what can take over from a run's last one. */
const INTO_RUN = new Set<MotionName>([
  ...RUNS,
  "bat_drop_run",
  "bat_bunt_run",
  "runner_break",
  "runner_tag_break",
]);
const FROM_RUN = new Set<MotionName>([
  ...RUNS,
  "slide_feet",
  "slide_popup",
  "slide_hook",
  "slide_head",
  "field_layout",
]);
/** Slower than this, metres a second, someone has all but stopped and steps off anew. */
const UNDER_WAY = 2;

/** Does the body carry its stride from one motion into the next? */
const strideGoesOn = (track: ActorTrack, before: ActorSegment, after: ActorSegment): boolean => {
  const { t0 } = after;
  if (
    Math.abs(before.t1 - t0) > 1e-3 ||
    !RUNS.has(isLocomotion(after.motion) ? after.motion : before.motion)
  )
    return false;
  if (!INTO_RUN.has(before.motion) || !FROM_RUN.has(after.motion)) return false;
  // A slide or a sprint out of the box moves the body itself, so its root stands still.
  return Math.max(...[-0.05, 0.05].map((d) => sampleRoot(track, t0 + d).speed)) > UNDER_WAY;
};

/** Side steps leave from the ready stance and end in it, and place their own feet. */
const slidesOn = (before: ActorSegment, after: ActorSegment): boolean =>
  (before.motion === "field_ready" && after.motion === "field_shuffle") ||
  before.motion === "field_shuffle";

/** All the runs and jogs that make up one journey with this one. */
const journeyOf = (
  track: ActorTrack,
  seg: ActorSegment,
): [first: ActorSegment, last: ActorSegment] => {
  if (!RUNS.has(seg.motion)) return [seg, seg];
  const { segments } = track;
  const at = segments.indexOf(seg);
  let [i, j] = [at, at];
  const joined = (n: number): boolean =>
    n > 0 &&
    n < segments.length &&
    RUNS.has(segments[n - 1].motion) &&
    RUNS.has(segments[n].motion) &&
    strideGoesOn(track, segments[n - 1], segments[n]);
  while (joined(i)) i -= 1;
  while (joined(j + 1)) j += 1;
  return [segments[i], segments[j]];
};

const BAG_TOP = 0.064;
/** From a bag's middle, metres: where a foot still comes down squarely on it. */
const ON_BAG = 0.14;
/** Farther than this from a bag's middle, a runner is not going over it. */
const NEAR_BAG = 0.45;
/** Middles of the bags. First and third lie wholly inside the lines, second on its spot. */
const BAGS: readonly GroundPoint[] = [
  [BASES[0][0] - 0.323, BASES[0][1]],
  BASES[1],
  [BASES[2][0] + 0.323, BASES[2][1]],
  HOME,
];

/** The bags a runner goes over, where a foot has to come down. */
const touchesOf = (track: ActorTrack, seg: ActorSegment, until: number): Touch[] => {
  if (track.role !== "batter" && !track.role.startsWith("runner")) return [];
  const scale = track.physique.height;
  const table = travelTable(track);
  const touches = BAGS.flatMap((bag): Touch[] => {
    let miss = NEAR_BAG;
    let touch: Touch | null = null;
    track.path.forEach((b, i) => {
      const a = track.path[i - 1];
      if (!a || b.t <= seg.t0 || a.t >= until) return;
      const [dx, dz] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
      const long = Math.hypot(dx, dz);
      if (long < 1e-3) return;
      const [x, z] = [bag[0] - a.at[0], bag[1] - a.at[1]];
      const k = clamp01((x * dx + z * dz) / (long * long));
      const off = Math.hypot(dx * k - x, dz * k - z);
      if (off >= miss) return;
      miss = off;
      const left = (x * dz - z * dx) / long;
      touch = {
        at: (table[i - 1] + long * k) / scale,
        rise: bag === HOME ? 0 : BAG_TOP / scale,
        // Someone who does everything the other way round has the other foot there.
        left:
          ((seg.params.side === "L" ? -1 : 1) * Math.sign(left) * Math.max(0, off - ON_BAG)) /
          scale,
      };
    });
    return touch ? [touch] : [];
  });
  return touches.sort((a, b) => a.at - b.at);
};

const SOON = 0.3;
/** The foot someone pushes off from as a run begins: the one nearer to where they are going. */
const standsOn = (track: ActorTrack, run: ActorSegment): Side | null => {
  const before = track.segments[track.segments.indexOf(run) - 1];
  if (!RUNS.has(run.motion) || !before || strideGoesOn(track, before, run)) return null;
  // A moment's idling before the run is part of it.
  const n = track.segments.indexOf(run);
  const { starts } = planOf(track);
  const own = starts.find((start) => start.segment === n);
  // Two runs that begin within a moment share one change, which carries the later one's number.
  const shared = starts.filter((start) => start.segment > n && start.t <= run.t0).pop();
  const since = (own ?? shared)?.t ?? run.t0;
  const root = sampleRoot(track, since - 1e-4);
  const { at } = sampleRoot(track, run.t0 + SOON);
  const [x, , z] = toLocal(root, 1, [at[0], groundHeight(...root.at), at[1]]);
  const pose = bodyAt(track, since - 1e-4);
  const [l, r] = [solePoint(pose, "l"), solePoint(pose, "r")];
  // Whoever has a foot in the air already swings that one.
  if (Math.abs(l[1] - r[1]) > 0.03) return l[1] < r[1] ? "l" : "r";
  return (l[0] - r[0]) * x + (l[2] - r[2]) * z >= 0 ? "l" : "r";
};

const footfallPlans = new WeakMap<ActorTrack, Map<ActorSegment, Footfall[]>>();
/** The steps of one journey. Kept per track object, because a draft's path still changes. */
const footfallsOf = (track: ActorTrack, seg: ActorSegment, scale: number): Footfall[] => {
  let plans = footfallPlans.get(track);
  if (!plans) footfallPlans.set(track, (plans = new Map()));
  let falls = plans.get(seg);
  if (!falls) {
    const [first, last] = journeyOf(track, seg);
    const end = Math.min(last.t1, track.path[track.path.length - 1].t);
    const distanceAt = (t: number) => sampleRoot(track, t).travelled / scale;
    falls =
      plans.get(first) ??
      planMotionSteps(first.motion, distanceAt, {
        t0: first.t0,
        t1: end,
        touches: touchesOf(track, first, end),
        onRight: standsOn(track, first) === (first.params.side === "L" ? "l" : "r"),
      });
    plans.set(first, falls);
    plans.set(seg, falls);
  }
  return falls;
};

const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));
const smooth = (k: number): number => k * k * (3 - 2 * k);

const TURN_REACH = 0.3;
/** Too little ground to tell a direction from, metres. */
const HARDLY = 0.4;
/**
 * Radians a second the way ahead bends to the left, over a stretch wide enough to lean into and out
 * of a turn. Someone who only turns to face another way, or starts or stops, has nothing to lean on.
 */
const turningAt = (track: ActorTrack, { seg, t }: { seg: ActorSegment; t: number }): number => {
  const [first, last] = journeyOf(track, seg);
  const [a, b, c] = [t - TURN_REACH, t, t + TURN_REACH].map(
    (at) => sampleRoot(track, Math.min(last.t1, Math.max(first.t0, at))).at,
  );
  const [came, goes] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])];
  if (Math.min(came, goes) < HARDLY) return 0;
  const before = Math.atan2(b[0] - a[0], b[1] - a[1]);
  const sure = smooth(clamp01(Math.min(came, goes) / HARDLY - 1));
  return (sure * turnBy(0, Math.atan2(c[0] - b[0], c[1] - b[1]) - before, 1)) / TURN_REACH;
};

/** Where the eyes go, seen by someone who is turning all the while. */
const watched = ({ watch }: ActorSegment, root: Root): Pick<ActorSegment["params"], "target"> => {
  if (!watch) return {};
  const [x, z] = [watch[0] - root.at[0], watch[1] - root.at[1]];
  const aside = turnBy(0, Math.atan2(x, z) - root.yaw, 1);
  return { target: [12 * Math.sin(aside), 0.6, 12 * Math.cos(aside)] };
};

/** Where someone is, and faces, at a distance along the path. */
const alongPath = (track: ActorTrack, distance: number): { at: GroundPoint; yaw: number } => {
  const { path } = track;
  const table = travelTable(track);
  const last = path.length - 1;
  if (distance <= 0) return { at: path[0].at, yaw: path[0].yaw ?? 0 };
  if (distance >= table[last]) return { at: path[last].at, yaw: path[last].yaw ?? 0 };
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid] <= distance) lo = mid;
    else hi = mid;
  }
  const [a, b] = [path[lo], path[hi]];
  const k = (distance - table[lo]) / Math.max(1e-6, table[hi] - table[lo]);
  return {
    at: [a.at[0] + (b.at[0] - a.at[0]) * k, a.at[1] + (b.at[1] - a.at[1]) * k],
    yaw: turnBy(a.yaw ?? 0, b.yaw ?? a.yaw ?? 0, k),
  };
};

/** Metres before the end of a run over which the feet take up the facing it ends in. */
const ARRIVING = 0.3;

/** The way ahead and behind as someone running sees it, so feet stay put while they turn. */
const wayOf = (
  track: ActorTrack,
  { seg, root, scale }: { seg: ActorSegment; root: Root; scale: number },
) => {
  const [first, last] = journeyOf(track, seg);
  const [begin, end] = [first.t0, last.t1].map((t) => sampleRoot(track, t));
  return (ahead: number): { x: number; z: number; yaw: number } => {
    const goal = root.travelled + ahead * scale;
    // Beyond either end of the run the way goes straight on.
    const within = Math.min(end.travelled, Math.max(begin.travelled, goal));
    // At either end someone may turn on the spot, so the distance alone would not do.
    let { at, yaw } = begin;
    if (within > begin.travelled + 1e-3) {
      ({ at, yaw } = alongPath(track, within));
      // Someone who turns on arrival puts the last foot down that way already, by degrees.
      const near = clamp01(1 - (end.travelled - within) / ARRIVING);
      yaw = turnBy(yaw, end.yaw, smooth(near));
    }
    const past = goal - within;
    const spot: Vec3 = [at[0] + Math.sin(yaw) * past, 0, at[1] + Math.cos(yaw) * past];
    const [x, , z] = toLocal(root, scale, spot);
    return { x, z, yaw: turnBy(0, yaw - root.yaw, 1) };
  };
};

const segmentPose = (track: ActorTrack, seg: ActorSegment, t: number, root: Root): BodyPose => {
  if (!isLocomotion(seg.motion))
    return sampleMotion(seg.motion, seg.offset + (t - seg.t0), {
      ...seg.params,
      ...watched(seg, root),
    });
  // Poses are for the reference height, so distances are measured in the same units.
  const scale = track.physique.height;
  return sampleMotion(seg.motion, seg.offset + (t - seg.t0), {
    ...seg.params,
    ...watched(seg, root),
    speed: root.speed / scale,
    travelled: root.travelled / scale,
    footfalls: footfallsOf(track, seg, scale),
    ...(RUNS.has(seg.motion) && {
      turning: turningAt(track, { seg, t }),
      way: wayOf(track, { seg, root, scale }),
    }),
  });
};

/** Re-expresses a pose from one root frame in another, so the body does not move in the world. */
const rebasePose = (pose: BodyPose, from: Root, to: Root, scale: number): BodyPose => {
  if (from === to) return pose;
  const origin = toLocal(to, scale, [from.at[0], groundHeight(...from.at), from.at[1]]);
  return movePose(pose, origin[0], origin[2], from.yaw - to.yaw);
};

/** The root an ended motion was played from, carried along with any travel since it ended. */
const carriedRoot = (track: ActorTrack, endedAt: number, now: Root): Root => {
  const old = sampleRoot(track, endedAt - 1e-4);
  const { at } = sampleRoot(track, endedAt);
  return { ...old, at: [old.at[0] + now.at[0] - at[0], old.at[1] + now.at[1] - at[1]] };
};

/** The path under a run that has just ended, less any facing the next motion took on at once. */
const ridingRoot = (track: ActorTrack, endedAt: number, now: Root): Root => ({
  ...now,
  yaw:
    now.yaw - turnBy(0, sampleRoot(track, endedAt).yaw - sampleRoot(track, endedAt - 1e-4).yaw, 1),
});

export type HandKind = "glove" | "throwing";

/** A reach lets go in time for the same hand's neighbouring one: catch first, then tag. */
const easeToward = (track: ActorTrack, reach: ReachConstraint, t: number): number =>
  track.reaches.reduce((ease, other) => {
    if (other === reach || other.hand !== reach.hand) return ease;
    const gap = other.t - reach.t;
    return Math.sign(gap) === Math.sign(t - reach.t) ? Math.min(ease, Math.abs(gap)) : ease;
  }, reach.ease);

/** Where a bat would hang in a motion that says nothing about it; the hand decides how nearly it can. */
const CARRIED_BAT: Vec3 = [0.08, -0.9, 0.42];

export interface ActorFrame {
  root: Root;
  scale: number;
  pose: BodyPose;
  hasBat: boolean;
  /** How far the throwing hand is closed on a ball: 0 without one, 1 with one in it. */
  onBall: number;
  /** Which pitch that hand is about to throw, or has just thrown. */
  grip?: PitchGrip;
}

/**
 * A stretch in which the feet have to go somewhere: into another motion, round to another facing,
 * or both. Bodies may blend from one to the next, feet have to be lifted and put down.
 */
interface Change {
  t0: number;
  t1: number;
  /** End of the crossfade from the motion before; `t0` when the motion stays the same. */
  blended: number;
  /** Null when both feet are fine where they are. */
  steps: {
    from: Root;
    before: BodyPose;
    after: BodyPose;
    turn: number;
    travel: Ground2;
    stopping: boolean;
  } | null;
  /** The first two steps of a run, instead. */
  off?: { from: Root; before: BodyPose; feet: Record<Side, FirstStep> };
}
/** How one foot gets from where it stood into the run. */
interface FirstStep {
  lifts: number;
  lands: number;
  /** Where the body is, and how, as it lands. */
  root: Root;
  pose: BodyPose;
}
type Ground2 = readonly [x: number, z: number];

/** Where a change begins, and how long the path keeps turning on the spot in it. */
interface Start {
  t: number;
  /** Segment that starts here, or -1 for a turn within one. */
  segment: number;
  /** The one the body is leaving. */
  leaving: number;
  turnsUntil: number;
}

const TURNING = 7 * (Math.PI / 180);
/** Turning faster than this on the move, radians a second, takes more than the gait's own steps. */
const SHARP = 2;
/** Slower than this, metres a second, a run has no steps of its own to turn with. */
const CREEPING = 0.5;
/** Seconds a motion that is under way at once, such as a throw or a run, gives the feet. */
const HURRIED = 0.46;
/** A turn that begins this soon after a new motion belongs to it. */
const TOGETHER = 0.3;
const FINE = 0.04;
/** Too short to be seen as a wait or a turn of its own before the next motion. */
const BRIEF = 0.2;

/** Stretches of path that swing round faster than planted feet could follow. */
const turnsOf = ({ path, segments }: ActorTrack): [from: number, until: number][] => {
  const turns: [number, number][] = [];
  path.forEach((b, i) => {
    const a = path[i - 1];
    const seconds = b.t - (a?.t ?? b.t);
    if (!a || seconds < 1e-4) return;
    const turn = Math.abs(turnBy(0, (b.yaw ?? 0) - (a.yaw ?? 0), 1));
    const still = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]) <= 0.01;
    if (still ? turn < TURNING : turn / seconds < SHARP) return;
    // A run puts its own feet down round the bend.
    const running = RUNS.has(segments[segmentIndex(segments, a.t)].motion);
    if (running && Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]) / seconds > CREEPING) return;
    const last = turns[turns.length - 1];
    if (last && a.t - last[1] < 1e-3) last[1] = b.t;
    else turns.push([a.t, b.t]);
  });
  return turns;
};

/** Slower than this, m/s, a run has no next stride in it, only a last step into standing. */
const LAST_STEP = 1.7;
const PULLS_UP = 0.4;
/** Whoever still has farther than this to come round, radians, does it in the stride. */
const SPUN = 0.6;
/**
 * When someone who runs up to a place begins to settle there. Distance drives a run's feet, so on
 * the last few inches the one in the air would hang there.
 */
const settlesFrom = (track: ActorTrack, before: ActorSegment, { t0, motion }: ActorSegment) => {
  if (!RUNS.has(before.motion) || isLocomotion(motion)) return t0;
  let from = t0;
  while (
    from - FINE > Math.max(before.t0 + BRIEF, t0 - PULLS_UP) &&
    sampleRoot(track, from - FINE).speed < LAST_STEP &&
    Math.abs(turnedSince(track, from - FINE, t0)) < SPUN
  )
    from -= FINE;
  return from;
};

/** One start for each new motion; a moment's idling between two movements is skipped. */
const motionStarts = (track: ActorTrack): Start[] => {
  const { segments } = track;
  return segments.slice(1).reduce<Start[]>((starts, seg, n) => {
    const { t0, motion, offset, params } = seg;
    const before = segments[n];
    // Cut in two for some other reason, such as the bat leaving the hands, but still going on.
    const same = motion === before.motion && params.style === before.params.style;
    if (same && Math.abs(before.offset + t0 - before.t0 - offset) < 1e-4) return starts;
    const last = starts[starts.length - 1];
    const idled = last && t0 - last.t < BRIEF && getMotionInfo(segments[n].motion).loop;
    const start = {
      t: settlesFrom(track, before, seg),
      segment: n + 1,
      leaving: n,
      turnsUntil: t0,
    };
    return idled
      ? [...starts.slice(0, -1), { ...start, t: last.t, leaving: last.leaving }]
      : [...starts, start];
  }, []);
};

const changeStarts = (track: ActorTrack): Start[] => {
  const starts = motionStarts(track);
  for (const [t0, t1] of turnsOf(track)) {
    const cuts = starts.map((s) => s.t).filter((t) => t > t0 + 1e-4 && t < t1 - 1e-4);
    [t0, ...cuts].forEach((from, n) => {
      const until = cuts[n] ?? t1;
      const before = starts.filter((s) => s.t <= from + 1e-4);
      const latest = before.reduce((best, s) => (best && best.t > s.t ? best : s), before[0]);
      const next = starts.find((s) => s.segment >= 0 && s.t > from + 1e-4 && s.t - from < BRIEF);
      if (latest && from < latest.t + TOGETHER) latest.turnsUntil = until;
      else if (next && cuts.includes(next.t)) next.t = from;
      else starts.push({ t: from, segment: -1, leaving: -1, turnsUntil: until });
    });
  }
  return starts.sort((a, b) => a.t - b.t);
};

/** How far round someone has come, followed all the way: half a circle has two shortest ways. */
const turnedSince = ({ path }: ActorTrack, from: number, until: number): number => {
  let turned = 0;
  for (let i = 1; i < path.length && path[i - 1].t < until; i++) {
    const [a, b] = [path[i - 1], path[i]];
    if (b.t <= from || b.t - a.t < 1e-6) continue;
    const share = (Math.min(until, b.t) - Math.max(from, a.t)) / (b.t - a.t);
    turned += share * turnBy(0, (b.yaw ?? 0) - (a.yaw ?? 0), 1);
  }
  return turned;
};

const LOOPS_ON = 1e5;
/** Hips lower than this, metres, are in a crouch. */
const UPRIGHT = 0.75;
/** No change takes longer than this once the path has stopped turning. */
const LONGEST = 1.6;

/** Sharper than this, radians, and the feet have to come round before anyone can run. */
const ABOUT = 1.75;
/** Shortest time, seconds, in which a heel comes off the ground. */
const PEELS = 0.14;
/** How far, metres, a body gets ahead of a foot before the foot has to leave the ground. */
const LEFT_BEHIND = 0.42;

/** The two steps that take someone from standing into a run, if there is time and room for them. */
const pushOff = (
  track: ActorTrack,
  seg: ActorSegment,
  { from, before, next }: { from: Root; before: BodyPose; next: number },
): Change["off"] => {
  if (!RUNS.has(seg.motion)) return undefined;
  const scale = track.physique.height;
  const falls = footfallsOf(track, seg, scale);
  const stands = standsOn(track, seg);
  const start = falls.findIndex((fall) => fall.at >= from.travelled / scale - 1e-3);
  if (!stands || falls.length < start + 4) return undefined;
  /** When the body has gone this far; found on the path, which is straight between its keys. */
  const when = (distance: number): number => {
    const table = travelTable(track);
    const i = table.findIndex((d, n) => d >= distance && track.path[n].t > seg.t0);
    if (i < 1) return Infinity;
    const [a, b] = [track.path[i - 1], track.path[i]];
    const k = (distance - table[i - 1]) / Math.max(1e-6, table[i] - table[i - 1]);
    return a.t + (b.t - a.t) * clamp01(k);
  };
  const [first, second] = [1, 2].map((n) => when(falls[start + n].at * scale) + 1e-3);
  if (second > Math.min(next, seg.t1)) return undefined;
  if (Math.abs(turnedSince(track, seg.t0, second)) > ABOUT) return undefined;
  const soon = sampleRoot(track, seg.t0 + SOON);
  const way = toLocal(from, scale, [soon.at[0], groundHeight(...from.at), soon.at[1]]);
  const far = Math.max(1e-6, Math.hypot(way[0], way[2]));
  const sole = solePoint(before, stands);
  const ahead = (sole[0] * way[0] + sole[2] * way[2]) / far;
  const left = when(from.travelled + Math.max(0.05, ahead + LEFT_BEHIND) * scale);
  const step = (lifts: number, lands: number): FirstStep => {
    const root = sampleRoot(track, lands);
    return { lifts, lands, root, pose: segmentPose(track, seg, lands, root) };
  };
  const swings = step(seg.t0, first);
  const pushes = step(Math.min(first, Math.max(seg.t0 + 0.08, left)), second);
  return {
    from,
    before,
    feet: stands === "l" ? { l: pushes, r: swings } : { l: swings, r: pushes },
  };
};

const planChange = (track: ActorTrack, start: Start, next: number): Change => {
  const scale = track.physique.height;
  const t0 = start.t;
  const from = sampleRoot(track, t0);
  const earlier = t0 - 1e-4;
  const before = rebasePose(bodyAt(track, earlier), sampleRoot(track, earlier), from, scale);
  const { segments } = track;
  const seg = segments[start.segment < 0 ? segmentIndex(segments, t0) : start.segment];
  const settles = !isLocomotion(seg.motion) && seg.t1 > LOOPS_ON;
  const stops = start.segment > 0 && RUNS.has(segments[start.leaving].motion);
  const end = (seconds: number) =>
    Math.min(next, Math.max(start.turnsUntil, t0 + Math.min(seconds, LONGEST)));
  const reach = (t1: number) => {
    // A motion that carries its own displacement hands it to the path as it ends: look just before.
    const last = Math.max(seg.t0, t1 - 1e-4);
    const to = sampleRoot(track, t1 === next ? last : t1);
    const after = withBatOf(track, t1)(segmentPose(track, seg, last, to), seg);
    const [x, , z] = toLocal(from, scale, [to.at[0], groundHeight(...from.at), to.at[1]]);
    const turn = turnedSince(track, t0, t1);
    // Into a crouch the heel stays up, and into another run the foot swings on.
    const stopping = stops && !isLocomotion(seg.motion) && after.pelvis[1] > UPRIGHT;
    return { from, before, after, turn, travel: [x, z] as const, stopping };
  };
  const goesOn =
    start.segment > 0 &&
    (strideGoesOn(track, segments[start.leaving], seg) || slidesOn(segments[start.leaving], seg));
  let t1 = end(HURRIED);
  let steps = reach(t1);
  if (goesOn || !needsSteps(steps.before, steps.after, steps.turn, steps.travel)) {
    const blended = start.segment < 0 ? t0 : Math.min(next, t0 + BLEND_SECONDS);
    return { t0, t1: blended, blended, steps: null };
  }
  const off = start.segment > 0 ? pushOff(track, seg, { from, before, next }) : undefined;
  if (off) {
    const landed = Math.max(off.feet.l.lands, off.feet.r.lands);
    return { t0, t1: landed, blended: Math.min(landed, t0 + BLEND_SECONDS), steps: null, off };
  }
  if (settles) {
    t1 = end(footworkSeconds(steps.before, steps.after, steps.turn));
    steps = reach(t1);
  }
  const fade = settles ? t1 - t0 : BLEND_SECONDS;
  return { t0, t1, blended: start.segment < 0 ? t0 : Math.min(t1, t0 + fade), steps };
};

interface ChangePlan {
  starts: Start[];
  changes: Map<Start, Change>;
}
const changePlans = new WeakMap<ActorTrack, ChangePlan>();
const planOf = (track: ActorTrack): ChangePlan => {
  let plan = changePlans.get(track);
  if (!plan) changePlans.set(track, (plan = { starts: changeStarts(track), changes: new Map() }));
  return plan;
};
/** The change under way at a moment, planned once per track object. */
const changeAt = (track: ActorTrack, t: number): { start: Start; change: Change } | null => {
  const { starts, changes } = planOf(track);
  let i = starts.length - 1;
  while (i >= 0 && starts[i].t > t) i--;
  if (i < 0) return null;
  const start = starts[i];
  if (t > start.turnsUntil + LONGEST && t > start.t + LONGEST) return null;
  let change = changes.get(start);
  if (!change) {
    change = planChange(track, start, starts[i + 1]?.t ?? Infinity);
    changes.set(start, change);
  }
  return t < change.t1 ? { start, change } : null;
};

/** Equipment belongs to the player's situation, never to whichever motion is playing. */
export const holdsBat = ({ equipment: { batUntil } }: ActorTrack, t: number): boolean =>
  batUntil !== undefined && t < batUntil;
/** The hand nearer the knob: the right one of left-handed hitters, whichever they throw with. It has the bat to itself whenever only one hand does. */
export const bottomHand = ({ segments }: ActorTrack): Side =>
  segments[0]?.params.side === "L" ? "r" : "l";

/** What a motion looks like on someone who holds a bat, if it does not say so itself. */
const withBatOf = (track: ActorTrack, t: number) => {
  if (!holdsBat(track, t)) return (pose: BodyPose): BodyPose => pose;
  const side = bottomHand(track);
  return (pose: BodyPose, { motion }: ActorSegment): BodyPose => {
    if (pose.batDir) return pose;
    const carried = placeBatArm(pose, side, RUNS.has(motion) ? "tucked" : "hanging");
    return { ...carried, batDir: batInFist(carried, side, CARRIED_BAT) };
  };
};

/** The body with its feet as the motions, and the changes between them, have it. */
const steppingAt = (track: ActorTrack, t: number): BodyPose => {
  const root = sampleRoot(track, t);
  const scale = track.physique.height;
  const equip = withBatOf(track, t);
  const { segments } = track;
  const now = changeAt(track, t);
  const current = segments[segmentIndex(segments, t)];
  if (!now) return equip(segmentPose(track, current, t, root), current);
  const { start, change } = now;
  const seg = segments[start.segment < 0 ? segmentIndex(segments, t) : start.segment];
  let pose = equip(segmentPose(track, seg, Math.max(t, seg.t0), root), seg);
  if (t < change.blended) {
    // A finished motion stays where it ended even though the path has moved on under it.
    const previous = segments[start.leaving];
    const old = isLocomotion(previous.motion)
      ? ridingRoot(track, start.t, root)
      : carriedRoot(track, start.t, root);
    const outgoing = rebasePose(
      equip(segmentPose(track, previous, t, old), previous),
      old,
      root,
      scale,
    );
    // Let it ride along with the new motion, so the crossfade adds no speed of its own.
    const first = segmentPose(track, seg, seg.t0, root).pelvis;
    const [dx, dz] = [pose.pelvis[0] - first[0], pose.pelvis[2] - first[2]];
    const k = (t - change.t0) / Math.max(1e-6, change.blended - change.t0);
    pose = blendPoses(movePose(outgoing, dx, dz, 0), pose, smooth(clamp01(k)));
  }
  if (change.off) {
    const { from, before, feet } = change.off;
    const swing = ({ lifts, lands }: FirstStep) => (t - lifts) / (lands - lifts);
    // The foot that leaves at once still peels its heel off first.
    const heel = ({ lifts }: FirstStep) =>
      clamp01((t - change.t0) / Math.max(PEELS, lifts - change.t0));
    const landing = (foot: FirstStep) => rebasePose(foot.pose, foot.root, root, scale);
    return applyPushOff(pose, {
      stood: rebasePose(before, from, root, scale),
      lands: { l: landing(feet.l), r: landing(feet.r) },
      swing: { l: swing(feet.l), r: swing(feet.r) },
      heel: { l: heel(feet.l), r: heel(feet.r) },
    });
  }
  if (!change.steps) return pose;
  const { from, before, after, turn, travel, stopping } = change.steps;
  const [x, , z] = toLocal(from, scale, [root.at[0], groundHeight(...from.at), root.at[1]]);
  return applyFootwork(pose, {
    before,
    after,
    turn,
    travel,
    turned: turnedSince(track, change.t0, t),
    travelled: [x, z],
    watching: seg.watch !== undefined,
    stopping,
    progress: (t - change.t0) / (change.t1 - change.t0),
    seconds: change.t1 - change.t0,
  });
};

/** Seconds before and after a greeting that a hand is led to the other one. */
const AIMED = 0.26;

/** The body with its feet, before the arms are moved clear of it and any hand is pulled to the ball. */
export const bodyAt = (track: ActorTrack, t: number): BodyPose => {
  const stepping = steppingAt(track, t);
  const pose = holdsBat(track, t) ? closeOnBat(stepping, bottomHand(track)) : stepping;
  const { segments } = track;
  if (RUNS.has(segments[segmentIndex(segments, t)].motion)) return easeLegs(pose);
  // The run is still in the body for as long as it blends into what comes next.
  const now = changeAt(track, t);
  if (!now || !RUNS.has(segments[now.start.leaving]?.motion)) return pose;
  const { t0, t1 } = now.change;
  return easeLegs(pose, 1 - smooth(clamp01((t - t0) / Math.max(1e-6, t1 - t0))));
};

/** Seconds between the moments at which the way out of someone's own body is worked out. */
const LOOKS = 1 / 16;
type Looks = Map<number, ArmShift>;
/** Enough for somebody who is seen moving; anything older is worked out again if it is needed. */
const REMEMBERED = 48;
const remember = (known: Looks, look: number, shift: ArmShift): ArmShift => {
  if (known.size >= REMEMBERED) known.clear();
  known.set(look, shift);
  return shift;
};
const clearances = new WeakMap<ActorTrack, Looks>();
const askedAt = (track: ActorTrack, asked: Looks, look: number): ArmShift => {
  const known = asked.get(look);
  if (known) return known;
  const { physique: build, throws, equipment } = track;
  const pose = bodyAt(track, look * LOOKS);
  return remember(asked, look, armShift(pose, { build, throws, glove: equipment.glove }));
};
/** Seconds around contact in which a swing goes exactly where the ball is. */
const CONTACT = 0.08;
/** How much the arms may be moved, 0 when the bat meets the ball. */
const freeToMove = ({ segments }: ActorTrack, t: number): number => {
  const { motion, params, t0, offset } = segments[segmentIndex(segments, t)];
  if (!params.target || (motion !== "bat_swing" && motion !== "bat_bunt")) return 1;
  const contact = t0 - offset + (getMotionInfo(motion, params).markers.contact ?? 0);
  return smooth(clamp01(Math.abs(t - contact) / CONTACT));
};
/**
 * What keeps the arms out of the body, eased between one look and the next by a quadratic B-spline. An
 * arm that sweeps through a leg has to choose a side of it, and would jump if asked every moment.
 */
export const clearanceAt = (track: ActorTrack, t: number): ArmShift => {
  let looks = clearances.get(track);
  if (!looks) clearances.set(track, (looks = new Map()));
  const middle = Math.round(t / LOOKS);
  const k = t / LOOKS - middle;
  const a = askedAt(track, looks, middle - 1);
  const b = askedAt(track, looks, middle);
  const c = askedAt(track, looks, middle + 1);
  if (a === UNMOVED && b === UNMOVED && c === UNMOVED) return UNMOVED;
  const free = freeToMove(track, t);
  const [wa, wb, wc] = [(0.5 - k) ** 2 / 2, 0.75 - k * k, (0.5 + k) ** 2 / 2].map((w) => w * free);
  const eased = new Float64Array(12);
  for (let i = 0; i < 12; i++) eased[i] = a[i] * wa + b[i] * wb + c[i] * wc;
  return eased;
};
/**
 * Motions are made for level ground. On the mound each foot comes down on the dirt below it, and
 * the body goes down the slope with the hips instead of hanging at the height of the rubber.
 */
const onSlope = (pose: BodyPose, root: Root, scale: number): BodyPose => {
  const from = groundHeight(...root.at);
  const drop = (p: Vec3): number => {
    const [x, , z] = toWorld(root, scale, p);
    return (groundHeight(x, z) - from) / scale;
  };
  const [under, left, right] = [pose.pelvis, pose.footL, pose.footR].map(drop);
  // Hips sink a little more for a foot that comes down lower, or its leg would be too short.
  const hips = Math.min(under, (under + Math.min(left, right)) / 2);
  if (!hips && !left && !right) return pose;
  const lower = ([x, y, z]: Vec3, by: number): Vec3 => [x, y + by, z];
  return {
    ...pose,
    pelvis: lower(pose.pelvis, hips),
    handL: lower(pose.handL, hips),
    handR: lower(pose.handR, hips),
    footL: lower(pose.footL, left),
    footR: lower(pose.footR, right),
  };
};

/** The points a hand is on its way to or from, and how much each has of it. */
const pullsOn = (track: ActorTrack, hand: HandKind, t: number): { target: Vec3; share: number }[] =>
  track.reaches.flatMap((reach) => {
    const off = Math.abs(t - reach.t);
    const ease = easeToward(track, reach, t);
    if (reach.hand !== hand || reach.like || !reach.target || off >= ease) return [];
    return [{ target: reach.target, share: smooth(1 - off / ease) }];
  });

/** How far the fingers close on a ball; most clips describe an empty hand. */
const BALL_GRIP = 0.7;
/** Seconds the fingers take to close on a ball that comes, and to open once it is gone. */
const CLOSING = 0.15;
const OPENING = 0.05;
const graspAt = ({ ballInHand = [] }: ActorTrack, t: number): number =>
  Math.max(
    0,
    ...ballInHand.map(([from, to]) =>
      smooth(clamp01(Math.min(1 - (from - t) / CLOSING, 1 - (t - to) / OPENING))),
    ),
  );
/** The grip of the ball that is in the hand, or was last, or will be first. */
const gripAt = ({ ballInHand = [] }: ActorTrack, t: number): PitchGrip | undefined =>
  (ballInHand.findLast(([from]) => from - CLOSING <= t) ?? ballInHand[0])?.[2];
const graspBall = (pose: BodyPose, track: ActorTrack, share: number): BodyPose => {
  if (share <= 0) return pose;
  const grip = track.throws === "R" ? "gripR" : "gripL";
  return { ...pose, [grip]: pose[grip] + (BALL_GRIP - pose[grip]) * share };
};

export const sampleActor = (track: ActorTrack, t: number): ActorFrame => {
  const root = sampleRoot(track, t);
  const scale = track.physique.height;
  const { throws } = track;
  let pose = onSlope(shiftArms(bodyAt(track, t), clearanceAt(track, t)), root, scale);
  for (const hand of ["glove", "throwing"] as const) {
    // From one point to the next in one go: pulled to both in turn, an arm ties itself in knots.
    let [pull, goal]: [number, Vec3] = [0, [0, 0, 0]];
    for (const { target, share } of pullsOn(track, hand, t)) {
      pull += share;
      goal = goal.map((v, n) => v + target[n] * share) as unknown as Vec3;
    }
    if (pull <= 0) continue;
    const target = toLocal(root, scale, goal.map((v) => v / pull) as unknown as Vec3);
    pose = applyReach(pose, hand, target, Math.min(1, pull), throws);
  }
  for (const reach of track.reaches) {
    if (!reach.like) continue;
    const off = Math.abs(t - reach.t);
    const ease = easeToward(track, reach, t);
    if (off >= ease) continue;
    const side = (reach.hand === "glove") === (throws === "R") ? "l" : "r";
    const model = { motion: reach.like, marker: "touch", after: t - reach.t } as const;
    pose = borrowArm(pose, model, side, Math.min(1, smooth(1 - off / ease) * 1.4));
    if (!reach.target) continue;
    // The arm comes up by itself; only the last bit is aimed, and nothing drags it back after.
    const aim = smooth(clamp01(1 - off / Math.min(ease, AIMED)));
    const target = toLocal(root, scale, reach.target);
    pose = reachWithArm(pose, reach.hand, target, { side, weight: aim, throws });
  }
  const onBall = graspAt(track, t);
  const holding = { hasBat: holdsBat(track, t), onBall, grip: gripAt(track, t) };
  return { root, scale, pose: graspBall(pose, track, onBall), ...holding };
};

/** Where a ball sits in this actor's hand or glove. */
export const handPoint = (track: ActorTrack, t: number, hand: HandKind): Vec3 => {
  const { pose, root, scale } = sampleActor(track, t);
  return toWorld(root, scale, ballPoint(pose, hand, track.throws));
};

/** Which way that hand is turned: x across it, y out of the palm, z toward the fingertips. */
export const handTurn = (track: ActorTrack, t: number, hand: HandKind): Quat => {
  const { pose, root } = sampleActor(track, t);
  const left = (hand === "glove") === (track.throws === "R");
  const [palm, dir] = left ? [pose.palmL, pose.handDirL] : [pose.palmR, pose.handDirR];
  const ahead = normalize(dir, [0, 0, 1]);
  const out = normalize(reject(palm, ahead));
  return multiply(axisAngle([0, 1, 0], root.yaw), fromBasis(cross(out, ahead), out, ahead));
};

/** Seconds a ball takes to pass between a player's own hands. */
export const HAND_CHANGE = 0.07;

const heldAt = (script: PlayScript, seg: BallSegment, t: number): Vec3 | null => {
  if (seg.kind !== "held") return null;
  const holder = script.actors.find((a) => a.role === seg.by);
  return holder ? handPoint(holder, t, seg.hand) : null;
};

/** Where a spare ball is, or null while it is out of the picture. */
export const sampleSpareBall = (script: PlayScript, n: number, t: number): Vec3 | null => {
  const ball = script.spareBalls[n];
  if (!ball?.length || t < ball[0].t0 || t > ball[ball.length - 1].t1) return null;
  return sampleSegments(script, ball, t);
};

/** The game ball stays in the pitcher's glove, out of sight, while they warm up with another. */
export const gameBallShows = ({ spareBalls }: Pick<PlayScript, "spareBalls">, t: number): boolean =>
  !spareBalls.some((ball) => {
    const first = ball[0];
    if (first?.kind !== "held" || first.by !== "P") return false;
    return t >= first.t0 && t <= ball[ball.length - 1].t1;
  });

export const sampleBall = (script: PlayScript, t: number): Vec3 | null =>
  sampleSegments(script, script.ball, t);

const sampleSegments = (script: PlayScript, ball: BallSegment[], t: number): Vec3 | null => {
  let i = 0;
  while (i < ball.length - 1 && ball[i + 1].t0 <= t) i++;
  const seg = ball[i];
  if (!seg) return null;
  if (seg.kind === "dead") return seg.at;
  if (seg.kind === "flight") return flightPosition(seg, t);
  if (seg.kind === "roll") {
    const k = Math.min(1, Math.max(0, (t - seg.t0) / Math.max(1e-6, seg.t1 - seg.t0)));
    const eased = rolled(seg.keeps, k);
    return [0, 1, 2].map((n) => seg.from[n] + (seg.to[n] - seg.from[n]) * eased) as unknown as Vec3;
  }
  const now = heldAt(script, seg, t);
  const before = i > 0 && t - seg.t0 < HAND_CHANGE ? ball[i - 1] : null;
  const was = before?.kind === "held" && before.by === seg.by ? heldAt(script, before, t) : null;
  if (!now || !was) return now;
  const k = smooth((t - seg.t0) / HAND_CHANGE);
  return [0, 1, 2].map((n) => was[n] + (now[n] - was[n]) * k) as unknown as Vec3;
};
