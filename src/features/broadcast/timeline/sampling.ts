import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { groundHeight } from "@feat/broadcast/field/ground";
import type { Footfall } from "@feat/broadcast/motion";
import {
  applyFootwork,
  applyReach,
  ballPoint,
  footworkSeconds,
  getMotionInfo,
  needsSteps,
  planMotionSteps,
  sampleMotion,
} from "@feat/broadcast/motion";
import type { BodyPose, MotionName } from "@feat/broadcast/motion/types";

import { flightPosition } from "./ballistics";
import { heightScaleOf } from "./cosmetic";
import { blendPoses, movePose } from "./poseBlend";
import type { ActorSegment, ActorTrack, BallSegment, PlayScript, ReachConstraint } from "./types";

/** Pure sampling of a play script: the same time always gives the same frame. */

const BLEND_SECONDS = 0.22;

/** Motions moved by the path; every other motion carries its own displacement. */
const LOCOMOTION: ReadonlySet<MotionName> = new Set([
  "walk",
  "jog",
  "run",
  "bat_walk",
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
const INTO_RUN = new Set<MotionName>([...RUNS, "bat_drop_run", "runner_break"]);
const FROM_RUN = new Set<MotionName>([...RUNS, "slide_feet", "slide_head"]);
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
    falls = plans.get(first) ?? planMotionSteps(first.motion, distanceAt, first.t0, end);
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
const turningAt = (track: ActorTrack, t: number): number => {
  const [a, b, c] = [t - TURN_REACH, t, t + TURN_REACH].map((at) => sampleRoot(track, at).at);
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

const segmentPose = (track: ActorTrack, seg: ActorSegment, t: number, root: Root): BodyPose => {
  if (!isLocomotion(seg.motion))
    return sampleMotion(seg.motion, seg.offset + (t - seg.t0), seg.params);
  // Poses are for the reference height, so distances are measured in the same units.
  const scale = heightScaleOf(track.playerId);
  return sampleMotion(seg.motion, seg.offset + (t - seg.t0), {
    ...seg.params,
    ...watched(seg, root),
    speed: root.speed / scale,
    travelled: root.travelled / scale,
    footfalls: footfallsOf(track, seg, scale),
    turning: RUNS.has(seg.motion) ? turningAt(track, t) : 0,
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

/** A bat carried through a motion that says nothing about it: hanging from a relaxed arm. */
const CARRIED_BAT: Vec3 = [0.08, -0.9, 0.42];
const withBat = (pose: BodyPose): BodyPose =>
  pose.batDir ? pose : { ...pose, batDir: CARRIED_BAT };

export interface ActorFrame {
  root: Root;
  scale: number;
  pose: BodyPose;
  hasBat: boolean;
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
  steps: { from: Root; before: BodyPose; after: BodyPose; turn: number; travel: Ground2 } | null;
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
/** Seconds a motion that is under way at once, such as a throw or a run, gives the feet. */
const HURRIED = 0.46;
/** A turn that begins this soon after a new motion belongs to it. */
const TOGETHER = 0.3;
/** Too short to be seen as a wait or a turn of its own before the next motion. */
const BRIEF = 0.2;

/** Stretches of path that swing round faster than planted feet could follow. */
const turnsOf = ({ path }: ActorTrack): [from: number, until: number][] => {
  const turns: [number, number][] = [];
  path.forEach((b, i) => {
    const a = path[i - 1];
    const seconds = b.t - (a?.t ?? b.t);
    if (!a || seconds < 1e-4) return;
    const turn = Math.abs(turnBy(0, (b.yaw ?? 0) - (a.yaw ?? 0), 1));
    const still = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]) <= 0.01;
    if (still ? turn < TURNING : turn / seconds < SHARP) return;
    const last = turns[turns.length - 1];
    if (last && a.t - last[1] < 1e-3) last[1] = b.t;
    else turns.push([a.t, b.t]);
  });
  return turns;
};

/** One start for each new motion; a moment's idling between two movements is skipped. */
const motionStarts = ({ segments }: ActorTrack): Start[] =>
  segments.slice(1).reduce<Start[]>((starts, { t0, motion, offset, params }, n) => {
    const before = segments[n];
    // Cut in two for some other reason, such as the bat leaving the hands, but still going on.
    const same = motion === before.motion && params.style === before.params.style;
    if (same && Math.abs(before.offset + t0 - before.t0 - offset) < 1e-4) return starts;
    const last = starts[starts.length - 1];
    const idled = last && t0 - last.t < BRIEF && getMotionInfo(segments[n].motion).loop;
    const start = { t: t0, segment: n + 1, leaving: n, turnsUntil: t0 };
    return idled
      ? [...starts.slice(0, -1), { ...start, t: last.t, leaving: last.leaving }]
      : [...starts, start];
  }, []);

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

const LOOPS_ON = 1e5;
/** No change takes longer than this once the path has stopped turning. */
const LONGEST = 1.6;

const planChange = (track: ActorTrack, start: Start, next: number): Change => {
  const scale = heightScaleOf(track.playerId);
  const t0 = start.t;
  const from = sampleRoot(track, t0);
  const earlier = t0 - 1e-4;
  const before = rebasePose(bodyAt(track, earlier), sampleRoot(track, earlier), from, scale);
  const { segments } = track;
  const seg = segments[start.segment < 0 ? segmentIndex(segments, t0) : start.segment];
  const settles = !isLocomotion(seg.motion) && seg.t1 > LOOPS_ON;
  const end = (seconds: number) =>
    Math.min(next, Math.max(start.turnsUntil, t0 + Math.min(seconds, LONGEST)));
  const reach = (t1: number) => {
    // A motion that carries its own displacement hands it to the path as it ends: look just before.
    const last = Math.max(seg.t0, t1 - 1e-4);
    const to = sampleRoot(track, t1 === next ? last : t1);
    const after = withBatOf(track, t1)(segmentPose(track, seg, last, to));
    const [x, , z] = toLocal(from, scale, [to.at[0], groundHeight(...from.at), to.at[1]]);
    return { from, before, after, turn: turnBy(0, to.yaw - from.yaw, 1), travel: [x, z] as const };
  };
  const goesOn =
    start.segment > 0 &&
    (strideGoesOn(track, segments[start.leaving], seg) || slidesOn(segments[start.leaving], seg));
  let steps = reach(end(HURRIED));
  let t1 = end(HURRIED);
  if (goesOn || !needsSteps(steps.before, steps.after, steps.turn, steps.travel)) {
    const blended = start.segment < 0 ? t0 : Math.min(next, t0 + BLEND_SECONDS);
    return { t0, t1: blended, blended, steps: null };
  }
  if (settles) {
    t1 = end(footworkSeconds(steps.before, steps.after, steps.turn));
    steps = reach(t1);
  }
  const fade = settles ? t1 - t0 : BLEND_SECONDS;
  return { t0, t1, blended: start.segment < 0 ? t0 : Math.min(t1, t0 + fade), steps };
};

const changePlans = new WeakMap<ActorTrack, { starts: Start[]; changes: Map<Start, Change> }>();
/** The change under way at a moment, planned once per track object. */
const changeAt = (track: ActorTrack, t: number): { start: Start; change: Change } | null => {
  let plan = changePlans.get(track);
  if (!plan) changePlans.set(track, (plan = { starts: changeStarts(track), changes: new Map() }));
  const { starts, changes } = plan;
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
const holdsBat = ({ equipment: { batUntil } }: ActorTrack, t: number): boolean =>
  batUntil !== undefined && t < batUntil;
const withBatOf = (track: ActorTrack, t: number) =>
  holdsBat(track, t) ? withBat : (pose: BodyPose) => pose;

/** The body with its feet, before any hand is pulled to the ball. */
const bodyAt = (track: ActorTrack, t: number): BodyPose => {
  const root = sampleRoot(track, t);
  const scale = heightScaleOf(track.playerId);
  const equip = withBatOf(track, t);
  const { segments } = track;
  const now = changeAt(track, t);
  if (!now) return equip(segmentPose(track, segments[segmentIndex(segments, t)], t, root));
  const { start, change } = now;
  const seg = segments[start.segment < 0 ? segmentIndex(segments, t) : start.segment];
  let pose = equip(segmentPose(track, seg, Math.max(t, seg.t0), root));
  if (t < change.blended) {
    // A finished motion stays where it ended even though the path has moved on under it.
    const previous = segments[start.leaving];
    const old = isLocomotion(previous.motion)
      ? ridingRoot(track, start.t, root)
      : carriedRoot(track, start.t, root);
    const outgoing = rebasePose(equip(segmentPose(track, previous, t, old)), old, root, scale);
    // Let it ride along with the new motion, so the crossfade adds no speed of its own.
    const first = segmentPose(track, seg, seg.t0, root).pelvis;
    const [dx, dz] = [pose.pelvis[0] - first[0], pose.pelvis[2] - first[2]];
    const k = (t - change.t0) / Math.max(1e-6, change.blended - change.t0);
    pose = blendPoses(movePose(outgoing, dx, dz, 0), pose, smooth(clamp01(k)));
  }
  if (!change.steps) return pose;
  const { from, before, after, turn, travel } = change.steps;
  const [x, , z] = toLocal(from, scale, [root.at[0], groundHeight(...from.at), root.at[1]]);
  const turned = turnBy(0, root.yaw - from.yaw, 1);
  return applyFootwork(pose, {
    before,
    after,
    turn,
    travel,
    // Nearly half a circle can come out as the other way round.
    turned: Math.abs(turned - turn) > Math.PI ? turned + 2 * Math.PI * Math.sign(turn) : turned,
    travelled: [x, z],
    watching: seg.watch !== undefined,
    progress: (t - change.t0) / (change.t1 - change.t0),
  });
};

export const sampleActor = (track: ActorTrack, t: number): ActorFrame => {
  const root = sampleRoot(track, t);
  const scale = heightScaleOf(track.playerId);
  let pose = bodyAt(track, t);
  for (const reach of track.reaches) {
    const off = Math.abs(t - reach.t);
    const ease = easeToward(track, reach, t);
    if (off >= ease) continue;
    const target = toLocal(root, scale, reach.target);
    pose = applyReach(pose, reach.hand, target, smooth(1 - off / ease), track.throws);
  }
  return { root, scale, pose, hasBat: holdsBat(track, t) };
};

/** Where a ball sits in this actor's hand or glove. */
export const handPoint = (track: ActorTrack, t: number, hand: HandKind): Vec3 => {
  const { pose, root, scale } = sampleActor(track, t);
  return toWorld(root, scale, ballPoint(pose, hand, track.throws));
};

/** Seconds a ball takes to pass between a player's own hands. */
const HAND_CHANGE = 0.07;

const heldAt = (script: PlayScript, seg: BallSegment, t: number): Vec3 | null => {
  if (seg.kind !== "held") return null;
  const holder = script.actors.find((a) => a.role === seg.by);
  return holder ? handPoint(holder, t, seg.hand) : null;
};

export const sampleBall = (script: PlayScript, t: number): Vec3 | null => {
  const { ball } = script;
  let i = 0;
  while (i < ball.length - 1 && ball[i + 1].t0 <= t) i++;
  const seg = ball[i];
  if (!seg) return null;
  if (seg.kind === "dead") return seg.at;
  if (seg.kind === "flight") return flightPosition(seg, t);
  if (seg.kind === "roll") {
    const k = Math.min(1, Math.max(0, (t - seg.t0) / Math.max(1e-6, seg.t1 - seg.t0)));
    const eased = 1 - (1 - k) ** 2;
    return [0, 1, 2].map((n) => seg.from[n] + (seg.to[n] - seg.from[n]) * eased) as unknown as Vec3;
  }
  const now = heldAt(script, seg, t);
  const before = i > 0 && t - seg.t0 < HAND_CHANGE ? ball[i - 1] : null;
  const was = before?.kind === "held" && before.by === seg.by ? heldAt(script, before, t) : null;
  if (!now || !was) return now;
  const k = smooth((t - seg.t0) / HAND_CHANGE);
  return [0, 1, 2].map((n) => was[n] + (now[n] - was[n]) * k) as unknown as Vec3;
};
