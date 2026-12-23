import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BAG_MIDDLES } from "@blipit/scene3d/field/geometry";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { REST_SKELETON } from "@blipit/scene3d/motion/skeleton";
import { solveTorso } from "@blipit/scene3d/motion/solver";
import { rotate } from "@blipit/scene3d/motion/vec";
import { handPoint, sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorSegment, ActorTrack } from "@blipit/scene3d/timeline/types";
import { bagSpot } from "@feat/broadcast/timeline/fielding";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { degreesBetween, distance, filmGame, jointsOf, label } from "./games.testHelper";

const FRAME = 1 / 60;
const FIELDER = /^(P|C|[123]B|SS|[LCR]F)$/;

interface Seen {
  where: string;
  value: number;
}
/** How much the pocket of a mitt that takes a low pitch looks at the pitcher, -1 to 1. */
const lowPockets: Seen[] = [];
/** Degrees between the chest of whoever turns a double play and where the ball goes. */
const pivots: Seen[] = [];
/** Metres from the back foot of a double-play turn, as the ball arrives, to the middle of the nearest bag. */
const onTheBag: Seen[] = [];
/** Fastest the shoulders of a catcher come up to throw, m/s. */
const risings: Seen[] = [];
/** Fastest the hips of someone go down for a tag, m/s. */
const drops: Seen[] = [];
/** Fastest a foot moves in a throw, m/s. */
const strides: Seen[] = [];
/** Seconds someone who just stopped running stands with one foot in the air. */
const frozen: Seen[] = [];
/** Highest heel on the ground, degrees, and biggest change of one in a frame, as a run ends. */
const tiptoes: Seen[] = [];
const flicks: Seen[] = [];
/** Fastest anybody still runs a moment before throwing the ball back to the pitcher, m/s. */
const stops: Seen[] = [];

/** Metres from the wrist as drawn, not as planned, to a ball that is being caught. */
const catches: Seen[] = [];
/** How much of their speed people who catch a fly at a run lose in the catch itself, m/s. */
const brakes: Seen[] = [];
/** Fastest a foot moves in a double-play turn, m/s. */
const turns: Seen[] = [];

/** Seconds by which a play ends before its last throw is caught. */
const cutOff: Seen[] = [];
/** Hardest that people slow down after catching a fly at a run, m/s². */
const slowing: Seen[] = [];

/** Metres from the bag to the nearest foot of whoever takes the ball there without a throw. */
const unassisted: Seen[] = [];
/** Metres between the hips of that fielder and of the runner they retire. */
const passing: Seen[] = [];
/** And between that fielder and the nearest teammate. */
const crowding: Seen[] = [];
/** Metres between a runner's hips and the ball on its way back to the pitcher. */
const backPast: Seen[] = [];

const FEET = ["l", "r"] as const;
type Point = "hips" | "shoulders" | "l" | "r";
const placesAt = (track: ActorTrack, t: number): Record<Point, Vec3> => {
  const { pose, root, scale } = sampleActor(track, t);
  const at = (point: Vec3): Vec3 => toWorld(root, scale, point);
  return {
    hips: at(pose.pelvis),
    shoulders: at(solveTorso(pose, REST_SKELETON).chestOrigin),
    l: at(solePoint(pose, "l")),
    r: at(solePoint(pose, "r")),
  };
};

const fastest = (
  track: ActorTrack,
  points: readonly Point[],
  [from, to]: readonly [number, number],
): number => {
  let most = 0;
  let last = placesAt(track, from);
  for (let t = from + FRAME; t < to; t += FRAME) {
    const now = placesAt(track, t);
    for (const point of points) most = Math.max(most, distance(now[point], last[point]) / FRAME);
    last = now;
  }
  return most;
};

const watchCatches = (script: PlayScript, track: ActorTrack): void =>
  script.ball.forEach((span, i) => {
    const next = script.ball[i + 1];
    if (span.kind !== "flight" || next?.kind !== "held") return;
    if (next.by !== track.role || next.hand !== "glove") return;
    const { pose, root, scale } = sampleActor(track, next.t0);
    const wrist = jointsOf(pose)[track.throws === "R" ? "hand_l" : "hand_r"];
    const away = distance(toWorld(root, scale, wrist), span.to);
    catches.push({ where: label(script, track.role, next.t0), value: away });
  });

const watchUnassisted = (script: PlayScript): void => {
  const { event, ball, revealAt } = script;
  const out = event.kind === "pitch" && event.moves.find(({ to }) => to === "out");
  const last = ball[ball.length - 1];
  const struck = ball.findIndex((b, i) => b.kind === "flight" && ball[i - 1]?.kind === "flight");
  if (!out || out.outAt === undefined || struck < 0 || last.kind !== "held") return;
  if (ball.slice(struck).some((b, i, rest) => b.kind === "flight" && rest[i - 1]?.kind === "held"))
    return;
  const track = script.actors.find(({ role }) => role === last.by)!;
  const [x, z] = BAG_MIDDLES[out.outAt];
  const runner = script.actors.find(
    ({ role }) => role === (out.from === "batter" ? "batter" : `runner_${out.from + 1}`),
  );
  let gap = Infinity;
  for (let t = revealAt - 1; runner && t < revealAt + 2; t += 1 / 30) {
    const [a, b] = [track, runner].map((actor) => sampleActor(actor, t).root.at);
    gap = Math.min(gap, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  passing.push({ where: label(script, track.role, revealAt), value: gap });
  let room = Infinity;
  for (const mate of script.actors)
    if (FIELDER.test(mate.role) && mate !== track)
      for (let t = revealAt - 1; t < revealAt + 1; t += 1 / 30) {
        const [a, b] = [track, mate].map((actor) => sampleRoot(actor, t).at);
        room = Math.min(room, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
  crowding.push({ where: label(script, track.role, revealAt), value: room });
  let nearest = Infinity;
  for (let t = revealAt - 2; t < revealAt + 0.5; t += 1 / 30) {
    const { l, r } = placesAt(track, t);
    // The top of a bag is 6 cm above the dirt.
    for (const foot of [l, r])
      if (foot[1] < 0.1) nearest = Math.min(nearest, Math.hypot(foot[0] - x, foot[2] - z));
  }
  unassisted.push({ where: label(script, track.role, revealAt), value: nearest });
};

/** Before a pitch, whoever ended the last play with the ball throws it back to the pitcher. */
const watchReturn = (script: PlayScript): void => {
  const at = script.ball.findIndex(({ kind }) => kind === "flight");
  const [thrown, caught] = script.ball.slice(at);
  if (thrown?.kind !== "flight" || caught?.kind !== "held" || caught.by !== "P") return;
  for (const runner of script.actors.filter(({ role }) => role.startsWith("runner"))) {
    let nearest = Infinity;
    for (let k = 0; k <= 1; k += 0.02) {
      const { at: spot } = sampleRoot(runner, thrown.t0 + (thrown.t1 - thrown.t0) * k);
      const [x, z] = [0, 2].map((n) => thrown.from[n] + (thrown.to[n] - thrown.from[n]) * k);
      nearest = Math.min(nearest, Math.hypot(spot[0] - x, spot[1] - z));
    }
    backPast.push({ where: label(script, runner.role, thrown.t0), value: nearest });
  }
};

const watchPivot = (script: PlayScript, track: ActorTrack, { t0 }: ActorSegment): void => {
  const thrown = script.ball.find(({ kind, t0: at }) => kind === "flight" && at > t0 + 0.4);
  if (thrown?.kind !== "flight") return;
  const { pose, root } = sampleActor(track, thrown.t0);
  const [x, , z] = rotate(solveTorso(pose, REST_SKELETON).chest, [0, 0, 1]);
  const goes = Math.atan2(thrown.to[0] - thrown.from[0], thrown.to[2] - thrown.from[2]);
  const where = label(script, track.role, thrown.t0);
  pivots.push({ where, value: Math.abs(degreesBetween(root.yaw + Math.atan2(x, z), goes)) });
  const back = placesAt(track, t0 + 0.22)[track.throws === "R" ? "r" : "l"];
  const metres = BAG_MIDDLES.slice(0, 3).map((bag) =>
    Math.hypot(back[0] - bag[0], back[2] - bag[1]),
  );
  onTheBag.push({ where, value: Math.min(...metres) });
};

const watchStop = (script: PlayScript, track: ActorTrack, t1: number): void => {
  let [longest, now] = [0, 0];
  let last = placesAt(track, t1 - 0.5);
  for (let t = t1 - 0.5 + FRAME; t < t1 + 0.6; t += FRAME) {
    const places = placesAt(track, t);
    // On the toes of one foot at least, with the body as good as standing.
    const pace = distance(places.hips, last.hips) / FRAME;
    const moves = Math.max(...FEET.map((foot) => distance(places[foot], last[foot]) / FRAME));
    const lifted = Math.abs(places.l[1] - places.r[1]) > 0.06;
    now = lifted && pace < 1.5 && moves < 1.7 ? now + FRAME : 0;
    longest = Math.max(longest, now);
    last = places;
  }
  frozen.push({ where: label(script, track.role, t1), value: longest });
};

const watchHeels = (script: PlayScript, track: ActorTrack, t1: number): void => {
  const where = label(script, track.role, t1);
  for (const side of FEET) {
    let [highest, quickest] = [0, 0];
    let last: number | undefined;
    for (let t = t1; t < t1 + 0.8; t += FRAME) {
      const { pose } = sampleActor(track, t);
      const heel = ((side === "l" ? pose.footRotL : pose.footRotR)[1] * 180) / Math.PI;
      if (solePoint(pose, side)[1] < 0.012) {
        highest = Math.max(highest, heel);
        if (last !== undefined) quickest = Math.max(quickest, Math.abs(heel - last));
      }
      last = heel;
    }
    tiptoes.push({ where, value: highest });
    flicks.push({ where, value: quickest });
  }
};

const watch = (script: PlayScript, track: ActorTrack): void =>
  track.segments.forEach((seg, i) => {
    const { motion, t0, t1 } = seg;
    const add = (list: Seen[], value: number) =>
      list.push({ where: label(script, track.role, t0), value });
    if (motion === "catcher_receive") {
      const caught = t0 + 0.45 - seg.offset;
      const { palmL, palmR } = sampleActor(track, caught).pose;
      const palm = track.throws === "R" ? palmL : palmR;
      if (handPoint(track, caught, "glove")[1] < 0.55) add(lowPockets, palm[2]);
    }
    if (motion === "catcher_throw") add(risings, fastest(track, ["shoulders"], [t0, t0 + 0.6]));
    if (motion === "field_tag") add(drops, fastest(track, ["hips"], [t0, t1]));
    if (motion === "field_throw") {
      add(strides, fastest(track, ["l", "r"], [t0, t0 + 0.6]));
      const [before] = track.segments.slice(Math.max(0, i - 1));
      if (t0 < 5 && /^(walk|jog|run)$/.test(before.motion))
        add(stops, sampleRoot(track, t0 - 0.05).speed);
    }
    if (motion === "field_pivot") {
      watchPivot(script, track, seg);
      add(turns, fastest(track, ["l", "r"], [t0, t0 + 1]));
    }
    if (motion === "field_catch_run") {
      const caught = t0 + 0.5 - seg.offset;
      const speeds = Array.from({ length: 12 }, (_, k) => sampleRoot(track, caught + k / 10).speed);
      add(slowing, Math.max(...speeds.slice(1).map((v, k) => (speeds[k] - v) * 10)));
      add(brakes, sampleRoot(track, caught - 0.2).speed - sampleRoot(track, caught + 0.1).speed);
    }
    const next = track.segments[i + 1];
    if (/^(jog|run)$/.test(motion) && /^(stand|field_ready)$/.test(next?.motion ?? ""))
      watchStop(script, track, t1);
    if (/^(jog|run|field_catch_run)$/.test(motion) && next?.motion === "stand")
      if (next.t1 - next.t0 > 0.8) watchHeels(script, track, t1);
  });

beforeAll(async () => {
  for (const seed of [42, 7])
    for (const script of filmGame(seed)) {
      await takeTurn();
      watchUnassisted(script);
      watchReturn(script);
      const [last] = script.ball.filter(({ kind }) => kind === "flight").slice(-1);
      if (last && !(script.event.kind === "pitch" && script.event.result === "homerun"))
        cutOff.push({ where: label(script, "ball", last.t1), value: last.t1 - script.duration });
      for (const track of script.actors)
        if (FIELDER.test(track.role)) {
          watch(script, track);
          watchCatches(script, track);
        }
    }
  // Games in which a first baseman takes bunts and slow grounders to the bag alone.
  // And one with a double play turned at second.
  for (const seed of [12, 13, 4])
    for (const script of filmGame(seed)) {
      await takeTurn();
      watchUnassisted(script);
      watchReturn(script);
      for (const track of script.actors)
        for (const seg of track.segments)
          if (/pivot/.test(seg.motion)) watchPivot(script, track, seg);
    }
  for (let seed = 14; (pivots.length < 2 || unassisted.length < 3) && seed < 30; seed += 1)
    for (const script of filmGame(seed)) {
      await takeTurn();
      watchUnassisted(script);
      for (const track of script.actors)
        for (const seg of track.segments)
          if (/pivot/.test(seg.motion)) watchPivot(script, track, seg);
    }
}, 900_000);

it("sees enough of everything in these games", () => {
  expect(lowPockets.length).toBeGreaterThan(40);
  expect(pivots.length).toBeGreaterThan(1);
  expect(risings.length).toBeGreaterThan(12);
  expect(drops.length).toBeGreaterThan(12);
  expect(strides.length).toBeGreaterThan(80);
  expect(frozen.length).toBeGreaterThan(800);
  expect(catches.length).toBeGreaterThan(300);
  expect(brakes.length).toBeGreaterThan(5);
});

it("a catcher takes a low pitch with the pocket to the pitcher, not to the ground", () => {
  expect(lowPockets.filter(({ value }) => value < 0.5)).toEqual([]);
});

it("whoever turns a double play touches the bag and throws the way they face", () => {
  expect(onTheBag.filter(({ value }) => value > 0.3)).toEqual([]);
  expect(pivots.filter(({ value }) => value > 45)).toEqual([]);
});

it("a double-play turn is stepped, not flicked round", () => {
  expect(turns.filter(({ value }) => value > 11)).toEqual([]);
});

it("the glove as drawn is where the ball is caught", () => {
  expect(catches.filter(({ value }) => value > 0.16)).toEqual([]);
});

it("someone who catches a fly at a run pulls up after the catch, not in it", () => {
  expect(brakes.filter(({ value }) => value > 1.5)).toEqual([]);
});

it("an out without a throw is made with a foot on the bag", () => {
  expect(unassisted.length).toBeGreaterThan(2);
  // One foot may come down beside the bag, by less than the length of a shoe.
  expect(unassisted.filter(({ value }) => value > 0.22).length).toBeLessThan(2);
  expect(unassisted.filter(({ value }) => value > 0.33)).toEqual([]);
});

it("a runner who is out that way does not run through the fielder", () => {
  expect(passing.filter(({ value }) => value < 0.6)).toEqual([]);
});

it("a teammate who came to cover leaves that fielder room", () => {
  expect(crowding.filter(({ value }) => value < 1.2)).toEqual([]);
});

it("the ball goes back to the pitcher past the runners, not through them", () => {
  expect(backPast.length).toBeGreaterThan(20);
  expect(backPast.filter(({ value }) => value < 0.65)).toEqual([]);
});

it("nobody brakes harder than people can", () => {
  expect(slowing.filter(({ value }) => value > 13)).toEqual([]);
});

it("no play is over while a throw is in the air", () => {
  expect(cutOff.filter(({ value }) => value > 0)).toEqual([]);
});

it("the catcher rises to throw instead of popping up", () => {
  expect(risings.filter(({ value }) => value > 4)).toEqual([]);
});

it("nobody's hips jump on the way down to a tag", () => {
  expect(drops.filter(({ value }) => value > 5.5)).toEqual([]);
});

it("the front foot strides into a throw instead of flicking across", () => {
  expect(strides.filter(({ value }) => value > 16)).toEqual([]);
});

it("nobody stops running with a foot in the air", () => {
  expect(frozen.filter(({ value }) => value > 0.28)).toEqual([]);
  const moments = frozen.filter(({ value }) => value > 0.2);
  expect(moments.length / frozen.length).toBeLessThan(0.01);
});

it("the heel of a foot that lands as a run ends comes down with the weight", () => {
  expect(tiptoes.length).toBeGreaterThan(400);
  expect(tiptoes.filter(({ value }) => value > 90)).toEqual([]);
  expect(flicks.filter(({ value }) => value > 20)).toEqual([]);
});

it("nobody stops dead to throw the ball back to the pitcher", () => {
  expect(stops.filter(({ value }) => value > 2)).toEqual([]);
});
