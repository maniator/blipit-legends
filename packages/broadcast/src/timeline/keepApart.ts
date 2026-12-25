import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { isLocomotion } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, ActorSegment, PathKey } from "@blipit/scene3d/timeline/types";

import type { ActorDraft } from "./actorDraft";
import { stepAside } from "./dugoutWay";

/** Closer than this, two people walk through each other; metres from middle to middle. */
const TOUCHING = 0.95;
/** What they leave each other instead. */
const ROOM = 1.15;
/** Seconds either side over which someone eases off their line and back onto it. */
const EASE = 0.9;
/** Nobody is moved in the first and last moments of a walk, so it starts and ends where it did. */
const ENDS = 0.5;
const STEP = 0.1;
/** How much of the way each pass goes: less later on, so someone between two people ends up midway. */
const PASSES = [1, 1, 0.5, 0.5, 0.25];

/** Where someone is, straight from the path: cheap enough to ask thousands of times. */
export const spotAt = (path: readonly PathKey[], t: number): GroundPoint => {
  const last = path[path.length - 1];
  if (t <= path[0].t) return path[0].at;
  if (t >= last.t) return last.at;
  let lo = 0;
  let hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const [a, b] = [path[lo], path[hi]];
  const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return [a.at[0] + (b.at[0] - a.at[0]) * k, a.at[1] + (b.at[1] - a.at[1]) * k];
};

/** The walk someone is on at `t`, away from its first and last moments. */
const walkAt = ({ track }: ActorDraft, t: number): ActorSegment | undefined =>
  track.segments.find(
    ({ motion, t0, t1 }) => isLocomotion(motion) && t > t0 + ENDS && t < t1 - ENDS,
  );

/** Metres between two keys below which a way has no heading to speak of. */
const CREEPS = 0.12;
const headingChange = (a: readonly GroundPoint[], b: readonly GroundPoint[]): number => {
  const [ax, az] = [a[1][0] - a[0][0], a[1][1] - a[0][1]];
  const [bx, bz] = [b[1][0] - b[0][0], b[1][1] - b[0][1]];
  if (Math.hypot(ax, az) < CREEPS || Math.hypot(bx, bz) < CREEPS) return 0;
  return Math.atan2(bx * az - bz * ax, bx * ax + bz * az);
};

/**
 * Leans a walk to one side around `t`, and turns the walker with it. In the dugout there is less
 * room beside the `usual` way.
 */
const lean = (
  { track }: ActorDraft,
  {
    t,
    by,
    walk: { t0, t1 },
    usual,
  }: {
    t: number;
    by: GroundPoint;
    walk: ActorSegment;
    usual: readonly PathKey[];
  },
): void => {
  const { path, team } = track;
  const moved = path.map((key, i): GroundPoint => {
    if (key.t <= t0 || key.t >= t1) return key.at;
    const ends = Math.min(1, (key.t - t0) / ENDS, (t1 - key.t) / ENDS);
    const share = ends * Math.exp(-(((key.t - t) / EASE) ** 2));
    const to: GroundPoint = [key.at[0] + by[0] * share, key.at[1] + by[1] * share];
    return team === null ? to : stepAside(usual[i].at, to, team);
  });
  track.path = path.map((key, i) => {
    if (key.t <= t0 || key.t >= t1 || i === 0 || i === path.length - 1)
      return { ...key, at: moved[i] };
    const turn = headingChange([path[i - 1].at, path[i + 1].at], [moved[i - 1], moved[i + 1]]);
    return { ...key, at: moved[i], yaw: key.yaw === undefined ? undefined : key.yaw + turn };
  });
};

/** Seconds over which stepping aside is evened out. */
const EVENS_OUT = 0.1;

/** Where there is little room somebody can only step aside so far: they slow into that, rather than stop dead. */
const evenOut = (track: ActorDraft["track"], usual: readonly PathKey[]): void => {
  const { path } = track;
  if (path === usual) return;
  const aside = path.map(({ at }, i): GroundPoint => [
    at[0] - usual[i].at[0],
    at[1] - usual[i].at[1],
  ]);
  track.path = path.map((key, i) => {
    const total: [number, number, number] = [0, 0, 0];
    const add = (j: number): boolean => {
      const away = Math.abs((path[j]?.t ?? Infinity) - key.t) / EVENS_OUT;
      if (away > 3) return false;
      const share = Math.exp(-(away ** 2));
      total[0] += aside[j][0] * share;
      total[1] += aside[j][1] * share;
      total[2] += share;
      return true;
    };
    add(i);
    // As many before as after, so that whoever stands still stays where they are.
    for (let by = 1; i >= by && i + by < path.length && add(i - by) && add(i + by); by += 1);
    const [x, z] = usual[i].at;
    return { ...key, at: [x + total[0] / total[2], z + total[1] / total[2]] };
  });
};

/** The moment two people are closest while they touch, and the gap between them then. */
const meeting = (a: ActorDraft, b: ActorDraft, [since, until]: readonly [number, number]) => {
  const from = Math.max(a.track.visible[0], b.track.visible[0], since);
  const to = Math.min(a.track.visible[1], b.track.visible[1], until);
  let closest: { t: number; metres: number; gap: GroundPoint } | null = null;
  for (let t = from; t < to; ) {
    const [p, q] = [spotAt(a.track.path, t), spotAt(b.track.path, t)];
    const gap: GroundPoint = [p[0] - q[0], p[1] - q[1]];
    const metres = Math.hypot(...gap);
    if (metres < (closest?.metres ?? TOUCHING) && (walkAt(a, t) || walkAt(b, t)))
      closest = { t, metres, gap };
    // Nobody closes faster than this, so people far apart need no second look for a while.
    t += Math.max(STEP, (metres - TOUCHING) / 14);
  }
  return closest;
};

/**
 * People whose ways cross step round each other instead of walking through. `movable` says who
 * may be asked to. Paths keep their times, their beginnings and their ends.
 */
export const keepApart = (
  people: Iterable<ActorDraft>,
  {
    since = 0,
    until,
    movable = () => true,
  }: {
    since?: number;
    until: number;
    movable?: (role: ActorRole, motion: ActorSegment["motion"]) => boolean;
  },
): void => {
  const all = [...people];
  const walkers = new Set(
    all.filter(({ track }) =>
      track.segments.some(({ motion, t0, t1 }) => isLocomotion(motion) && t1 > since && t0 < until),
    ),
  );
  const usual = new Map(all.map((one) => [one, one.track.path]));
  for (const share of PASSES) {
    let met = false;
    all.forEach((a, i) =>
      all.slice(i + 1).forEach((b) => {
        if (!walkers.has(a) && !walkers.has(b)) return;
        const close = meeting(a, b, [since, until]);
        if (!close) return;
        const { t, metres, gap } = close;
        // Both give way if both are walking, or else the one who is.
        const movers = [a, b].flatMap((one) => {
          const walk = walkAt(one, t);
          return walk && movable(one.track.role, walk.motion) ? [{ one, walk }] : [];
        });
        if (movers.length === 0) return;
        met = true;
        const [before, after] = [t - STEP, t + STEP].map((s) => {
          const [p, q] = [spotAt(a.track.path, s), spotAt(b.track.path, s)];
          return [p[0] - q[0], p[1] - q[1]];
        });
        const [vx, vz] = [after[0] - before[0], after[1] - before[1]];
        const speed = Math.max(1e-6, Math.hypot(vx, vz));
        // Square to how they pass, on the side they are on already.
        const side = vz * gap[0] - vx * gap[1] < 0 ? -1 : 1;
        const away: GroundPoint =
          metres > 0.1
            ? [gap[0] / metres, gap[1] / metres]
            : [(vz / speed) * side, (-vx / speed) * side];
        for (const { one, walk } of movers) {
          const push = share * ((ROOM - metres) / movers.length) * (one === a ? 1 : -1);
          lean(one, {
            t,
            by: [away[0] * push, away[1] * push],
            walk,
            usual: usual.get(one)!,
          });
        }
      }),
    );
    if (!met) break;
  }
  for (const one of walkers) evenOut(one.track, usual.get(one)!);
};
