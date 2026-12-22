import type { Track } from "@blipit/engine";
import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance } from "@blipit/scene3d/field/geometry";

import type { ScriptDraft } from "./scriptDraft";

/** Ticks of the engine in a second. */
const TICKS = 50;
/** Metres someone has to have gone in a play for it to be worth showing. */
const WORTH_IT = 1.5;
/** Metres from the first and the last spot that still count as standing there. */
const STILL = 0.4;
/** Samples between two spots that a run is led through. */
const APART = 5;
/** Seconds and metres in which whoever is still running when the play ends pulls up. */
const PULLS_UP = { seconds: 0.8, metres: 1.6 };
/** Metres a second that nobody runs faster than. */
const FASTEST = 7.2;

/** The way one player went, second by second after contact. */
const wayOf = (track: Track, playerId: string): { t: number; at: GroundPoint }[] => {
  const column = track.who.indexOf(playerId);
  if (column < 0) return [];
  return track.rows.map((row, i) => ({
    t: (track.from + i * track.every) / TICKS,
    at: [row[2 * column] / 100, row[2 * column + 1] / 100],
  }));
};

/** Fielders go where the engine sent them after a ball that nobody caught. */
export const chaseFoul = (
  draft: ScriptDraft,
  { track, contactAt }: { track: Track; contactAt: number },
): void => {
  for (const role of DEFENSIVE_POSITIONS) {
    const actor = draft.get(role);
    const way = wayOf(track, actor.track.playerId ?? "");
    const last = way[way.length - 1];
    if (!last || distance(way[0].at, last.at) < WORTH_IT) continue;
    const start = way.findLastIndex(({ at }) => distance(at, way[0].at) < STILL);
    const stop = way.findIndex(({ at }) => distance(at, last.at) < STILL);
    const t0 = contactAt + way[start].t;
    const via = way.filter((_, i) => i > start && i < stop && (i - start) % APART === 0);
    const [before, end] = [via.at(-1)?.at ?? way[start].at, last.at];
    const metres = distance(before, end);
    const running = stop >= way.length - 2 && metres > STILL;
    const on = running ? PULLS_UP.metres / metres : 0;
    const stops: GroundPoint = [
      end[0] + (end[0] - before[0]) * on,
      end[1] + (end[1] - before[1]) * on,
    ];
    const spots = [...via.map(({ at }) => at), stops];
    const from = actor.setsOffFrom(t0).at;
    const long = spots.reduce((sum, at, i) => sum + distance(i ? spots[i - 1] : from, at), 0);
    const there = contactAt + way[stop].t + (running ? PULLS_UP.seconds : 0);
    actor.go({ t0, t1: Math.max(there, t0 + long / FASTEST + 0.4), via: spots });
  }
};
