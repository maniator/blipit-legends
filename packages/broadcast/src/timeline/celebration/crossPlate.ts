import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";

import type { ActorDraft } from "../actorDraft";

const PLATE: GroundPoint = [0, 0];
/** Seconds before the plate that a trot begins to turn into a walk. */
const EASES = 1.1;
/** Metres a second on average from there on: still a jog on the plate, a walk soon after. */
const SLOWING = 2.9;
/** Close enough to a base to have touched it, metres. */
const ON_BASE = 0.45;

/** When somebody first gets to a base after `from`, or null if they don't go there. */
export const touches = (actor: ActorDraft, base: GroundPoint, from: number): number | null => {
  // One copy for the whole search: the sampler remembers each track it has seen.
  const track = { ...actor.track };
  for (let t = from; t <= actor.arrival; t += 0.05)
    if (distance(sampleRoot(track, t).at, base) < ON_BASE) return t;
  return null;
};

/** The way from third base over the plate and on, in a bend where the dugout is behind him. */
const overThePlate = (side: 1 | -1): GroundPoint[] =>
  side === 1 ? [PLATE, [1.1, 0.5]] : [PLATE, [0.75, 1], [0.1, 1.75], [-0.9, 1.75]];

export interface Crossing {
  /** When his foot is on the plate. */
  touch: number;
  /** When he is past it and walking. */
  past: number;
}

/**
 * Nobody stops on the plate. He slows down on the last few steps, treads on it in stride and
 * keeps going, to `to` if it is given or else a step or two toward his dugout.
 */
export const crossPlate = (
  actor: ActorDraft,
  home: number,
  { side, to, pace = SLOWING }: { side: 1 | -1; to?: readonly GroundPoint[]; pace?: number },
): Crossing => {
  const t0 = home - EASES;
  const via = to ? [PLATE, ...to] : overThePlate(side);
  const metres = [actor.where(t0).at, ...via].reduce(
    (sum, at, i, all) => sum + (i ? distance(all[i - 1], at) : 0),
    0,
  );
  const past = t0 + metres / pace;
  actor.go({ t0, t1: past, via, from: actor.speedAt(t0), carry: true });
  return { touch: touches(actor, PLATE, t0) ?? home, past };
};

/** Seconds from a run to standing still. */
const PULLS_UP = 1.4;

/** Someone on the run doesn't stop dead: a few shorter steps first. Returns when he has. */
export const pullUp = (actor: ActorDraft, t: number): number => {
  const speed = actor.speedAt(t - 0.02);
  if (speed < 1.2) return t;
  const { at } = actor.where(t);
  const { at: before } = actor.where(t - 0.1);
  const metres = Math.max(1e-6, distance(before, at));
  const further = speed * PULLS_UP * 0.5;
  const to: GroundPoint = [
    at[0] + ((at[0] - before[0]) / metres) * further,
    at[1] + ((at[1] - before[1]) / metres) * further,
  ];
  actor.go({ t0: t, t1: t + PULLS_UP, via: [to], from: speed });
  return t + PULLS_UP;
};

/** Walks on to a place and turns to face what he came for. Returns when he is there. */
export const walkOn = (
  actor: ActorDraft,
  t0: number,
  { at, yaw }: { at: GroundPoint; yaw: number },
): number => {
  const t1 = t0 + 0.4 + distance(actor.where(t0).at, at) / 1.6;
  actor.go({ t0, t1, via: [at], yaw, from: actor.speedAt(t0 - 0.02) });
  return t1;
};
