import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";

import type { ActorDraft } from "../actorDraft";

/** Shoulder to shoulder, metres of ring per person. */
const ELBOW = 0.74;
const INNER = 1.0;
const ROW = 0.8;

/** Places in rings round a point, the inner ring first. */
export const rings = (count: number, middle: GroundPoint): GroundPoint[] => {
  const places: GroundPoint[] = [];
  for (let row = 0; places.length < count; row += 1) {
    const radius = INNER + row * ROW;
    const room = Math.floor((2 * Math.PI * radius) / ELBOW);
    const here = Math.min(room, count - places.length);
    for (let i = 0; i < here; i += 1) {
      const angle = ((i + row * 0.5) / here) * Math.PI * 2 + row;
      places.push([middle[0] + Math.sin(angle) * radius, middle[1] + Math.cos(angle) * radius]);
    }
  }
  return places;
};

/** Gives each person the free place that is nearest, those with the shortest way first. */
export const takePlaces = (
  people: readonly { actor: ActorDraft; t: number }[],
  middle: GroundPoint,
): Map<ActorDraft, GroundPoint> => {
  const free = rings(people.length, middle);
  const places = new Map<ActorDraft, GroundPoint>();
  const near = [...people].sort(
    (a, b) => distance(a.actor.where(a.t).at, middle) - distance(b.actor.where(b.t).at, middle),
  );
  for (const { actor, t } of near) {
    const { at } = actor.where(t);
    // The inner ring fills before anyone stands behind it.
    const inner = Math.min(...free.map((p) => Math.round(distance(p, middle) * 10)));
    const open = free.filter((p) => Math.round(distance(p, middle) * 10) === inner);
    const best = open.reduce((a, b) => (distance(b, at) < distance(a, at) ? b : a));
    free.splice(free.indexOf(best), 1);
    places.set(actor, best);
  }
  return places;
};

interface Party {
  middle: GroundPoint;
  from: number;
  until: number;
}

/** Up and down with the others from `t` until the party breaks up. */
export const jump = (actor: ActorDraft, t: number, until: number): void => {
  const vary = cosmeticFor(`jump:${actor.track.playerId}:${until}`);
  actor.loop("hop", t);
  actor.loop("stand", until + vary.range(-0.3, 0.3));
};

/** Jumping up and down on the spot brings somebody round bit by bit, never in one turn. */
export const turnRound = (
  actor: ActorDraft,
  { from, until, to }: { from: number; until: number; to: GroundPoint },
): void => {
  const { at, yaw } = actor.where(from);
  actor.track.path.push({ t: from, at, yaw }, { t: until, at, yaw: yawToward(at, to) });
};

/** `heroes` in the middle, everybody else round them, all jumping. Returns when it breaks up. */
export const mob = (
  heroes: readonly ActorDraft[],
  others: readonly ActorDraft[],
  { middle, from, until }: Party,
): number => {
  const places = takePlaces(
    others.map((actor) => ({ actor, t: from })),
    middle,
  );
  const join = (actor: ActorDraft, to: GroundPoint, pace: number): void => {
    const hero = heroes.includes(actor);
    // Whoever is keenest gets there first.
    const vary = cosmeticFor(`mob:${actor.track.playerId}:${from}`);
    const t0 = hero ? Math.max(from, actor.arrival) : from + vary.range(0, 0.7);
    const metres = distance(actor.where(t0).at, to);
    const t1 = t0 + metres / pace + 0.35;
    const yaw = hero ? undefined : yawToward(to, middle);
    actor.go({ t0, t1, via: [to], yaw, from: actor.speedAt(t0 - 0.02) });
    jump(actor, Math.min(until - 0.5, hero ? t0 + 0.1 : t1 + 0.1), until);
  };
  heroes.forEach((hero, i) => join(hero, [middle[0] + i * 0.5, middle[1]], 2.4));
  others.forEach((actor) => join(actor, places.get(actor)!, 2.8));
  return until;
};
