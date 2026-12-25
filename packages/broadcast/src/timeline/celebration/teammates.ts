import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, dugoutSpot, dugoutTunnel, yawToward } from "@blipit/scene3d/field/geometry";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import type { ActorDraft } from "../actorDraft";
import { elsewhere, seatIdle, seatsFor, seatSpot } from "../bench";
import { isBelow } from "../dugoutWay";
import { routeLength } from "../route";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";

export const sideOf = (team: 0 | 1): 1 | -1 => (team === 1 ? 1 : -1);

/** Jogging pace out of the dugout, m/s. */
const RUSH = 4.8;

/**
 * The two gaps in the dugout rail, each as a point behind it and one in front of it, and the way
 * from there through the doorway at the back.
 */
export const DOORS: readonly {
  inside: GroundPoint;
  outside: GroundPoint;
  tunnel: "plate" | "outfield";
}[] = [
  { inside: [18.3, 7.1], outside: [16.7, 5.5], tunnel: "plate" },
  { inside: [28.1, -3.1], outside: [26.5, -4.6], tunnel: "outfield" },
];

/** The way through the rail between a place in the dugout and one on the field. */
const doorBetween = (team: 0 | 1, seat: GroundPoint, field: GroundPoint) => {
  const doors = DOORS.map(({ inside, outside, tunnel }) => ({
    ...dugoutTunnel(team, tunnel),
    inside: [sideOf(team) * inside[0], inside[1]] as GroundPoint,
    outside: [sideOf(team) * outside[0], outside[1]] as GroundPoint,
  }));
  const metres = (door: (typeof doors)[number]) =>
    distance(seat, door.inside) + distance(door.outside, field);
  return doors.reduce((a, b) => (metres(b) < metres(a) ? b : a));
};

/** Everyone in uniform who is not on the field: the bench first, then the bullpen. */
const reserves = ({ before }: PlayEvent, team: 0 | 1): (string | null)[] => [
  ...Array.from({ length: 9 }, (_, i) => resolveBatterPlayerId(before, team, i)),
  ...(before.rosterBench?.[team] ?? []),
  ...(before.rosterPitchers?.[team] ?? []),
];

/**
 * Up to `count` teammates who will leave the dugout. Whoever the bench has on a seat gets up from
 * that seat, so nobody is in two places. The others come out of the clubhouse.
 */
export const callOut = (
  draft: ScriptDraft,
  event: PlayEvent,
  { team, stage, count }: { team: 0 | 1; stage: Stage | null; count: number },
): ActorDraft[] => {
  const seats = seatsFor(draft, event, { team, stage });
  const busy = new Set([...draft.actors.values()].map(({ track }) => track.playerId));
  // Those still on their way in from the last play are drawn elsewhere.
  stage?.players.forEach(({ role, playerId }) => role.startsWith("bench_") || busy.add(playerId));
  const free = [...seats, ...reserves(event, team)].filter(
    (id, i, all): id is string => typeof id === "string" && !busy.has(id) && all.indexOf(id) === i,
  );
  return free.slice(0, count).map((playerId, i) => {
    const seat = seats.indexOf(playerId);
    const was = seat >= 0 ? elsewhere(draft, stage, { team, seat, playerId }) : "below";
    const { before, hidden } = dugoutTunnel(team, "plate");
    const below = { at: hidden, yaw: yawToward(hidden, before) };
    const place = was === "below" ? below : (was ?? seatSpot(team, seat));
    const mate = draft.add({
      role: `mate_${i}` as ActorRole,
      team,
      playerId,
      at: place.at,
      yaw: place.yaw,
      side: "R",
      equipment: { glove: "none", head: "cap" },
      idle: was ? "stand" : seatIdle(seat),
    });
    // Unseen until he runs out, unless he has a seat on the bench.
    mate.track.visible = [Infinity, mate.track.visible[1]];
    return mate;
  });
};

/** Runs from the dugout to a spot, up the steps. Returns the arrival time. */
export const runOut = (
  mate: ActorDraft,
  { t, to, yaw, pace = RUSH }: { t: number; to: GroundPoint; yaw?: number; pace?: number },
): number => {
  const { team, visible } = mate.track;
  mate.track.visible = [Math.min(visible[0], t), visible[1]];
  const here = mate.where(t).at;
  const { before, inside, outside } = doorBetween(team!, here, to);
  const via = [...(isBelow(here, team!) ? [before] : []), inside, outside, to];
  const t1 = t + routeLength([here, ...via]) / pace + 0.6;
  mate.go({ t0: t, t1, via, yaw });
  return t1;
};

interface Crowd {
  at: GroundPoint;
  radius: number;
}

/** A point beside a crowd that stands in the way, if one does. */
const roundThe = ({ at, radius }: Crowd, from: GroundPoint, to: GroundPoint): GroundPoint[] => {
  const metres = distance(from, to);
  const [dx, dz] = [(to[0] - from[0]) / metres, (to[1] - from[1]) / metres];
  const along = (at[0] - from[0]) * dx + (at[1] - from[1]) * dz;
  if (along < 0 || along > metres) return [];
  const off = (at[0] - from[0]) * dz - (at[1] - from[1]) * dx;
  if (Math.abs(off) > radius) return [];
  const step = (off > 0 ? 1 : -1) * (Math.abs(off) - radius);
  return [[from[0] + dx * along + dz * step, from[1] + dz * along - dx * step]];
};

/** Through the gap in the dugout rail and the doorway behind it, out of sight. */
export const goIn = (actor: ActorDraft, t: number, pace = 1.7, crowd?: Crowd): number => {
  const { track } = actor;
  const here = actor.where(t).at;
  const seat = dugoutSpot(track.team!);
  const { inside, outside, before, hidden } = doorBetween(track.team!, seat, here);
  const way = [outside, inside, before, hidden];
  const via = [...(crowd ? roundThe(crowd, here, outside) : []), ...way];
  const t1 = t + routeLength([here, ...via]) / pace + 0.4;
  actor.go({ t0: t, t1, via });
  track.visible = [track.visible[0], t1];
  return t1;
};

/** Small differences between people, the same every time this play is shown. */
export const quirks = (event: PlayEvent, topic: string) =>
  cosmeticFor(`celebration:${topic}:${event.seq}:${event.after.teams.join()}:${event.after.score}`);
