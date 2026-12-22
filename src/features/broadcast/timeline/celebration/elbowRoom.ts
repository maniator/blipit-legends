import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import { isLocomotion, sampleRoot, turnBy } from "@blipit/scene3d/timeline/sampling";

import type { ActorDraft } from "../actorDraft";
import type { ScriptDraft } from "../scriptDraft";

/** Seconds between the moments that are looked at. */
const STEP = 0.12;
/** What two people on the move leave between them, middle to middle, in metres. */
const ROOM = 0.62;
/** Nobody is led further from their own way than this. */
const FURTHEST = 1.1;
/** Seconds it takes to step aside, and to be back in place for a slap or a stop. */
const EASE = 0.4;
const ROUNDS = 30;
/** Only people who come this close to each other can end up in each other's way. */
const NEAR = ROOM + 1;
const TINY = 1e-4;

/** One person's way, moment by moment, in flat arrays: this runs while a game is on screen. */
interface Walk {
  actor: ActorDraft;
  x: Float64Array;
  z: Float64Array;
  /** 0 where someone has to be exactly there, 1 where they may give way. */
  free: Float64Array;
  /** 0 while nobody can see them. */
  seen: Uint8Array;
  dx: Float64Array;
  dz: Float64Array;
}

const plan = (actor: ActorDraft, from: number, count: number): Walk => {
  // One copy for all of it: how far somebody has come is worked out once for each copy.
  const track = { ...actor.track };
  const { segments, reaches, visible } = track;
  const numbers = () => new Float64Array(count);
  const [x, z, free] = [numbers(), numbers(), numbers()];
  const seen = new Uint8Array(count);
  const walks = segments.filter((s) => isLocomotion(s.motion));
  for (let k = 0; k < count; k += 1) {
    const t = from + k * STEP;
    [x[k], z[k]] = sampleRoot(track, t).at;
    seen[k] = visible[0] <= t && t < visible[1] ? 1 : 0;
    const walk = walks.find((s) => s.t0 <= t && t <= s.t1);
    let ease = walk ? Math.min(t - walk.t0, walk.t1 - t) : 0;
    for (const reach of reaches) ease = Math.min(ease, Math.abs(reach.t - t) - reach.ease);
    free[k] = Math.max(0, Math.min(1, ease / EASE));
  }
  return { actor, x, z, free, seen, dx: numbers(), dz: numbers() };
};

/** Pushes two people apart at one moment, whoever is free to move. */
const part = (a: Walk, b: Walk, k: number): void => {
  let x = a.x[k] + a.dx[k] - b.x[k] - b.dx[k];
  let z = a.z[k] + a.dz[k] - b.z[k] - b.dz[k];
  const metres = Math.sqrt(x * x + z * z);
  if (metres >= ROOM) return;
  if (metres < 0.05) {
    // On top of each other: step off to either side of the way.
    const next = Math.min(k + 1, a.x.length - 1);
    x = a.z[k] - a.z[next] || 1;
    z = a.x[next] - a.x[k];
  }
  const push = ((ROOM - metres) / Math.hypot(x, z)) * 0.5;
  const share = a.free[k] / (a.free[k] + b.free[k]);
  a.dx[k] += x * push * share;
  a.dz[k] += z * push * share;
  b.dx[k] -= x * push * (1 - share);
  b.dz[k] -= z * push * (1 - share);
};

/** Nobody jumps sideways: each step aside is shared with the moments round it. */
const calm = ({ dx, dz, free }: Walk): void => {
  const last = free.length - 1;
  let px = dx[0];
  let pz = dz[0];
  for (let k = 0; k <= last; k += 1) {
    const next = k < last ? k + 1 : k;
    const x = (px + dx[k] * 2 + dx[next]) / 4;
    const z = (pz + dz[k] * 2 + dz[next]) / 4;
    px = dx[k];
    pz = dz[k];
    if (x === 0 && z === 0) continue;
    const most = FURTHEST * free[k];
    const metres = Math.sqrt(x * x + z * z);
    const keep = metres > most ? most / metres : 1;
    dx[k] = Math.abs(x * keep) < TINY ? 0 : x * keep;
    dz[k] = Math.abs(z * keep) < TINY ? 0 : z * keep;
  }
};

/** Everyone who comes near someone else, and when. */
const closeCalls = (walks: readonly Walk[], count: number): [Walk, Walk, number][] => {
  const close: [Walk, Walk, number][] = [];
  for (let i = 0; i < walks.length; i += 1)
    for (let j = i + 1; j < walks.length; j += 1) {
      const [a, b] = [walks[i], walks[j]];
      for (let k = 0; k < count; k += 1) {
        if (!a.seen[k] || !b.seen[k] || a.free[k] + b.free[k] === 0) continue;
        if (Math.abs(a.x[k] - b.x[k]) < NEAR && Math.abs(a.z[k] - b.z[k]) < NEAR)
          close.push([a, b, k]);
      }
    }
  return close;
};

/** Times a way is evened out. */
const SOFTER = 3;

/** Nobody turns a sharp corner on the run: the way round it is evened out a little. */
const soften = ({ actor, free }: Walk, from: number): void => {
  const loose = ({ t }: { t: number }): boolean => {
    const k = Math.floor((t - from) / STEP);
    return k > 0 && k + 1 < free.length && free[k] > 0.7 && free[k + 1] > 0.7;
  };
  for (let pass = 0; pass < SOFTER; pass += 1)
    actor.track.path = actor.track.path.map((key, i, path) => {
      const [before, after] = [path[i - 1], path[i + 1]];
      if (!before || !after || !loose(key)) return key;
      // Only between keys that are evenly spaced, or somebody would speed up and slow down.
      if (Math.abs(after.t + before.t - 2 * key.t) > 0.03 || after.t - before.t > 3 * STEP)
        return key;
      const mid = (n: 0 | 1): number => (before.at[n] + 2 * key.at[n] + after.at[n]) / 4;
      return { ...key, at: [mid(0), mid(1)] as GroundPoint };
    });
  // And he looks where he is going, all the way round.
  actor.track.path = actor.track.path.map((key, i, path) => {
    const [before, after] = [path[i - 1], path[i + 1]];
    if (!before || !after || key.yaw === undefined || !loose(key)) return key;
    if (distance(before.at, after.at) < 0.12) return key;
    return { ...key, yaw: turnBy(key.yaw, yawToward(before.at, after.at), 1) };
  });
};

/**
 * A dozen people through one gap in a rail, or in and out of the same few metres of grass: this
 * leads those who are walking round each other from `from` on. Whoever stands still or is about to
 * touch a hand stays exactly where planned.
 */
export const makeRoom = (draft: ScriptDraft, from: number): void => {
  const actors = [...draft.actors.values()].filter(({ track }) => track.team !== null);
  const until = Math.min(from + 60, Math.max(...actors.map((actor) => actor.arrival)));
  const count = Math.ceil((until - from) / STEP) + 1;
  const walks = actors.map((actor) => plan(actor, from, count));
  const close = closeCalls(walks, count);
  const involved = new Set(close.flatMap(([a, b]) => [a, b]));
  for (let round = 0; round < ROUNDS; round += 1) {
    for (const [a, b, k] of close) part(a, b, k);
    involved.forEach(calm);
  }
  for (const { actor, dx, dz } of involved) {
    actor.track.path = actor.track.path.map((key) => {
      const place = (key.t - from) / STEP;
      const k = Math.floor(place);
      if (k < 0 || k >= count - 1) return key;
      const between = (d: Float64Array): number => d[k] + (d[k + 1] - d[k]) * (place - k);
      return { ...key, at: [key.at[0] + between(dx), key.at[1] + between(dz)] as GroundPoint };
    });
  }
  for (const walk of walks) soften(walk, from);
};
