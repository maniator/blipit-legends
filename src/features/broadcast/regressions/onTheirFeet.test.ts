import { getMotionInfo } from "@blipit/scene3d/motion";
import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { degreesBetween, distance, filmGame, jointsOf, label } from "./games.testHelper";

const STEP = 1 / 30;
const THROWS = /^(?:field_throw|field_toss|catcher_throw|warmup_throw)$/;
const FIELDS = /^field_(?:ground|backhand)$/;

const throws: { where: string; motion: string; crouched: boolean; low: number; rise: number }[] =
  [];
const unassisted: {
  where: string;
  crossed: number;
  spun: number;
  slid: number;
  room: number;
}[] = [];

/** How fast first basemen go to the bag, by whether the batter turns out to be safe. */
const paces: { safe: boolean; pace: number }[] = [];
const turns: { where: string; onBag: number; fastest: number; crossed: number }[] = [];

/** Metres by which the right foot is to the left of the left one. */
const crossing = (track: ActorTrack, t: number): number => {
  const { foot_l: left, foot_r: right } = jointsOf(sampleActor(track, t).pose);
  return right[0] - left[0];
};
const moments = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(2, Math.floor((to - from) / STEP)) }, (_, n) => from + n * STEP);

/** First basemen on their last strides to the bag, and there until they stretch for the throw. */
const measureTurns = (script: PlayScript, track: ActorTrack): void =>
  track.segments.forEach(({ motion, t0, t1 }, i) => {
    const came = track.segments[i - 1];
    if (motion !== "field_target" || !came || !/^(?:run|jog)$/.test(came.motion)) return;
    const times = moments(Math.max(came.t0 + 0.4, t0 - 1.2), t1);
    const yaws = times.map((t) => sampleActor(track, t).root.yaw);
    const { event } = script;
    if (event.kind === "pitch" && track.role === "1B") {
      const batter = event.moves.find(({ from }) => from === "batter");
      const metres = distance(
        [...sampleRoot(track, came.t0).at, 0],
        [...sampleRoot(track, t0).at, 0],
      );
      if (batter) paces.push({ safe: batter.to !== "out", pace: metres / (t0 - came.t0) });
    }
    turns.push({
      where: label(script, track.role, t0),
      onBag: Math.abs(degreesBetween(sampleRoot(track, t0).yaw, sampleRoot(track, t1).yaw)),
      // Over three pictures, so that one uneven step does not count.
      fastest: Math.max(
        ...yaws.slice(3).map((yaw, n) => Math.abs(degreesBetween(yaws[n], yaw)) / (3 * STEP)),
      ),
      crossed: Math.max(...times.map((t) => crossing(track, t))),
    });
  });

const measureThrows = (script: PlayScript, track: ActorTrack): void =>
  track.segments.forEach(({ motion, t0, offset, t1 }, i) => {
    if (!THROWS.test(motion)) return;
    const release = t0 - offset + (getMotionInfo(motion).markers.release ?? 0);
    if (release > t1) return;
    const hips = (t: number): number => sampleActor(track, t).pose.pelvis[1];
    const span = (from: number, to: number): number[] =>
      Array.from({ length: Math.round((to - from) / STEP) + 1 }, (_, n) => hips(from + n * STEP));
    const before = span(release - 1.8, release);
    const crouched = /^catcher_/.test(track.segments[i - 1]?.motion ?? "");
    throws.push({
      where: label(script, track.role, release),
      motion,
      crouched,
      // A throw to a bag cannot wait until somebody stands; a toss to the mound can.
      low: Math.min(
        ...span(release - (crouched && motion !== "catcher_throw" ? 0.6 : 0.15), release + 0.3),
      ),
      rise: Math.max(...before.slice(3).map((y, n) => (y - before[n]) / (3 * STEP))),
    });
  });

/** Infielders who take a grounder to the bag themselves. */
const measureLegs = (script: PlayScript, track: ActorTrack): void =>
  track.segments.forEach(({ motion, t1 }, i) => {
    const next = track.segments.slice(i + 1, i + 3).map((segment) => segment.motion);
    if (!FIELDS.test(motion) || !next.some((name) => /^(?:run|jog|walk|sprint)$/.test(name)))
      return;
    const times = moments(t1, t1 + 3);
    const roots = times.map((t) => sampleRoot(track, t));
    const runners = script.actors.filter(({ role }) => /^(?:batter|runner)/.test(role));
    unassisted.push({
      where: label(script, track.role, t1),
      crossed: Math.max(...times.map((t) => crossing(track, t))),
      // How fast they come round while they stand still, radians a second.
      spun: Math.max(
        ...roots.slice(1).map(({ yaw, speed }, n) => {
          return speed < 0.3 ? Math.abs(degreesBetween(roots[n].yaw, yaw)) / STEP : 0;
        }),
      ),
      // Feet that stand do not travel: a moment is left for the last stride to end.
      slid: Math.max(
        0,
        ...times.map((t, n) => {
          const doing = track.segments.find((segment) => segment.t0 <= t && t < segment.t1);
          const stands = doing?.motion === "stand" && t > doing.t0 + 0.2;
          return stands ? roots[n].speed : 0;
        }),
      ),
      room: Math.min(
        ...runners.flatMap((runner) =>
          times.map((t, n) => {
            const { at, speed } = sampleRoot(runner, t);
            // One who waits near by for the ball to be fielded is not in anybody's way.
            return speed > 1 ? distance(at, roots[n].at) : Infinity;
          }),
        ),
      ),
    });
  });

beforeAll(async () => {
  for (const seed of [42, 3, 7])
    for (const script of filmGame(seed)) {
      await takeTurn();
      for (const track of script.actors) {
        measureThrows(script, track);
        measureTurns(script, track);
        if (track.role !== "P" && track.role !== "C") measureLegs(script, track);
      }
    }
}, 240_000);

it("has everybody on their feet for every throw", () => {
  expect(throws.filter(({ motion }) => motion === "field_toss").length).toBeGreaterThan(100);
  expect(throws.filter(({ motion }) => motion === "catcher_throw").length).toBeGreaterThan(10);
  expect(throws.filter(({ low }) => low < 0.76)).toEqual([]);
});

it("has the catcher get up no faster than legs can push", () => {
  const fromCrouch = throws.filter(({ crouched }) => crouched);
  expect(fromCrouch.length).toBeGreaterThan(100);
  // Popping up for a throw to a bag is quicker than getting up to toss the ball back.
  const most = (motion: string): number => (motion === "catcher_throw" ? 2 : 1.2);
  expect(fromCrouch.filter(({ motion, rise }) => rise > most(motion))).toEqual([]);
});

it("keeps the legs of an infielder who takes it to the bag from crossing", () => {
  expect(unassisted.length).toBeGreaterThan(5);
  // A stride brings a foot under the body and a little over, as in any run.
  expect(unassisted.filter(({ crossed }) => crossed > 0.25)).toEqual([]);
  expect(unassisted.filter(({ spun }) => spun > 400)).toEqual([]);
});

it("has that infielder run on past the bag and leave the runner room", () => {
  expect(unassisted.filter(({ slid }) => slid > 0.8)).toEqual([]);
  expect(unassisted.filter(({ room }) => room < 0.7)).toEqual([]);
});

it("has the first baseman come round to the throw on the way in, not by spinning on the bag", () => {
  expect(turns.length).toBeGreaterThan(20);
  expect(turns.filter(({ onBag }) => onBag > 110)).toEqual([]);
  expect(turns.filter(({ fastest }) => fastest > 260)).toEqual([]);
  expect(turns.filter(({ crossed }) => crossed > 0.3).length).toBeLessThan(turns.length / 30);
});

it("has the first baseman hurry to the bag the same way for a safe batter as for an out", () => {
  const median = (safe: boolean): number => {
    const all = paces.filter((run) => run.safe === safe).map(({ pace }) => pace);
    expect(all.length).toBeGreaterThan(3);
    return all.sort((a, b) => a - b)[Math.floor(all.length / 2)];
  };
  expect(Math.abs(median(true) - median(false))).toBeLessThan(0.4);
});
