import type { Track } from "@blipit/engine";
import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance } from "@blipit/scene3d/field/geometry";
import type { MotionName } from "@blipit/scene3d/motion/types";

import type { ActorDraft } from "./actorDraft";
import { spotAt } from "./keepApart";
import { TICKS } from "./recordedBall";
import type { ScriptDraft } from "./scriptDraft";

/** Where somebody was at a moment of the script. */
export interface Stop {
  t: number;
  at: GroundPoint;
}

/** Slower than this, metres a second, nobody is going anywhere. */
const STANDS = 0.7;
/** Samples a pause has to last to count as one. */
const PAUSE = 6;
/** Metres someone has to go for it to be worth showing. */
const WORTH_IT = 1.5;
/** Samples between two spots that a run is led through. */
const APART = 5;
/** Seconds and metres in which whoever is still running when the play ends pulls up. */
const PULLS_UP = { seconds: 0.8, metres: 1.6 };
/** Metres a second that no fielder runs faster than, and seconds lost at the start and the end. */
const FASTEST = 7.2;
const GETS_GOING = 0.4;

/** The way one player went, a tenth of a second apart. */
export const wayOf = (track: Track, playerId: string | null, t0: number): Stop[] => {
  const column = track.who.indexOf(playerId ?? "");
  if (column < 0) return [];
  return track.rows.map((row, i) => ({
    t: t0 + (track.from + i * track.every) / TICKS,
    at: [row[2 * column] / 100, row[2 * column + 1] / 100],
  }));
};

export const spotOn = (way: Stop[], t: number): GroundPoint =>
  spotAt(
    way.map((stop) => ({ ...stop, yaw: 0 })),
    t,
  );

/** First and last sample of every run, with short stops left out. */
const runsIn = (way: Stop[]): [number, number][] => {
  const runs: [number, number][] = [];
  for (let i = 1; i < way.length; i++) {
    const speed = distance(way[i - 1].at, way[i].at) / (way[i].t - way[i - 1].t);
    if (speed < STANDS) continue;
    const last = runs[runs.length - 1];
    if (last && i - 1 - last[1] < PAUSE) last[1] = i;
    else runs.push([i - 1, i]);
  }
  return runs;
};

const farthest = (way: Stop[], [start, stop]: [number, number]): number =>
  Math.max(...way.slice(start, stop + 1).map(({ at }) => distance(at, way[start].at)));

interface Follow {
  /** Free from here on, and has to be there by then. */
  from: number;
  until?: number;
  /** Where to end up instead of the exact spot. */
  spot?: GroundPoint;
  yaw?: number;
  then?: MotionName;
  /** Metres a second they can keep up over a longer way. */
  pace?: number;
}

/** Someone goes where the engine sent them, when it did. */
export const follow = (
  actor: ActorDraft,
  way: Stop[],
  { from, until = Infinity, spot, yaw, then, pace = FASTEST }: Follow,
): void => {
  const part = way.filter(({ t }) => t >= from && t <= until);
  const runs = part.length > 1 ? runsIn(part).filter((run) => farthest(part, run) > WORTH_IT) : [];
  let free = from;
  runs.forEach(([start, stop], i) => {
    const last = i === runs.length - 1;
    const end = part[stop];
    const via = part.filter((_, n) => n > start && n < stop && (n - start) % APART === 0);
    const before = via[via.length - 1]?.at ?? part[start].at;
    const metres = distance(before, end.at);
    // Whoever is still on the move when the engine stopped looking needs a few steps to stop.
    const running = last && !spot && until === Infinity && stop === part.length - 1 && metres > 0.4;
    const on = running ? PULLS_UP.metres / metres : 0;
    const stops: GroundPoint = [
      end.at[0] + (end.at[0] - before[0]) * on,
      end.at[1] + (end.at[1] - before[1]) * on,
    ];
    const spots = [...via.map(({ at }) => at), last && spot ? spot : stops];
    const t0 = Math.max(free, part[start].t);
    const here = actor.setsOffFrom(t0).at;
    const long = spots.reduce((sum, at, n) => sum + distance(n ? spots[n - 1] : here, at), 0);
    const natural = Math.max(
      end.t + (running ? PULLS_UP.seconds : 0),
      t0 + long / pace + GETS_GOING,
    );
    free = Math.min(until, natural);
    if (free > t0 + 0.1) actor.go({ t0, t1: free, via: spots, ...(last && { yaw, then }) });
  });
  if (runs.length || !spot || until === Infinity) return;
  // Only a step or two away.
  const metres = distance(actor.setsOffFrom(from).at, spot);
  const t0 = Math.max(from, until - metres / 3 - 0.8);
  if (metres > 0.25 && until - t0 > 0.2) actor.go({ t0, t1: until, via: [spot], yaw, then });
};

/** Fielders go where the engine sent them after a ball that nobody caught. */
export const chaseFoul = (
  draft: ScriptDraft,
  { track, contactAt }: { track: Track; contactAt: number },
): void => {
  for (const role of DEFENSIVE_POSITIONS) {
    const actor = draft.get(role);
    follow(actor, wayOf(track, actor.track.playerId, contactAt), { from: contactAt });
  }
};
