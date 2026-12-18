import type { State } from "@feat/gameplay/context/gameStateTypes";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { expect, it } from "vitest";

import {
  type BroadcastFrame,
  type BroadcastPlay,
  broadcastPlayDuration,
  createFieldTransition,
  fieldTransitionDuration,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "../model";
import { BASES, distanceXZ } from "../model/field";
import { dugout, dugoutAisle, onDeck } from "../model/sideline";
import { event, game, strikeout } from "../model/transitionFixtures.testHelpers";
import { PlaybackClock } from "./playback";

const appearances: [SimulationOutcome, number][] = [
  [strikeout, 0],
  [{ kind: "strikeout", swung: false }, 0],
  [{ kind: "groundout", contact: "ground", forceBase: 1 }, 0],
  [{ kind: "flyout", contact: "deep" }, 0],
  [{ kind: "double-play", contact: "ground", forceBase: 2 }, 0],
  [{ kind: "fielder-choice", contact: "ground", forceBase: 2 }, 1],
  [{ kind: "walk", intentional: false }, 1],
  [{ kind: "walk", intentional: true }, 1],
  [{ kind: "single", contact: "line" }, 1],
  [{ kind: "double", contact: "line" }, 2],
  [{ kind: "triple", contact: "deep" }, 3],
  [{ kind: "home-run", contact: "deep" }, 0],
];

function appearance(outcome: SimulationOutcome, base: number) {
  const before: State =
    outcome.kind === "double-play" || outcome.kind === "fielder-choice"
      ? { ...game, baseLayout: [1, 0, 0], baseRunnerIds: ["a8", null, null] }
      : game;
  const after: State = {
    ...game,
    pitchKey: 1,
    batterIndex: [1, 0],
    score: [outcome.kind === "home-run" ? 1 : 0, 0],
    baseLayout: [0, 0, 0],
    baseRunnerIds: [null, null, null],
  };
  if (base) {
    after.baseLayout[base - 1] = 1;
    after.baseRunnerIds[base - 1] = "a0";
  }
  return event(before, after, outcome);
}

function start(play: BroadcastPlay, speed: number) {
  const transition = createFieldTransition(play.after, play)!;
  const clock = new PlaybackClock();
  const state = { play, snapshot: play.after, transition, speed, paused: false };
  clock.update(state);
  const read = () =>
    clock.progress < 1
      ? sampleBroadcastPlay(play, clock.progress)
      : clock.transition
        ? sampleFieldTransition(clock.transition, clock.transitionProgress)
        : sampleBroadcastIdle(play.after);
  clock.tick(broadcastPlayDuration(speed, play) - 0.005);
  const finalPlay = read();
  clock.tick(0.01);
  expect(clock.progress).toBe(1);
  expect(clock.takeCompletion()).toBeUndefined();
  const exchange = read();
  for (const previous of finalPlay.players) {
    const actor = exchange.players.find((p) => p.team === previous.team && p.id === previous.id)!;
    expect(distanceXZ(actor.position, previous.position)).toBeLessThan(0.001);
  }
  return { read, clock, length: fieldTransitionDuration(speed, transition), state };
}

const actor = (frame: BroadcastFrame, id: string) => frame.players.find((p) => p.id === id)!;

it.each(appearances)("completes the entire %o exchange before another pitch", (outcome, base) => {
  const play = appearance(outcome, base);
  for (const speed of [6500, 9000]) {
    const { read, clock, length } = start(play, speed);
    expect(length).toBeGreaterThan((8500 * speed) / 6500);
    expect(distanceXZ(actor(read(), "a1").position, onDeck(0))).toBeLessThan(0.1);
    const motions = new Set<string>();
    const resets = new Set<string>();
    let last = actor(read(), "a0").position;
    let gate = Infinity;
    for (let step = 1; step <= 79; step++) {
      clock.tick(length / 80);
      const frame = read();
      const seen = new Set(frame.players.map((p) => p.team + "/" + p.id));
      if (seen.size !== frame.players.length) throw new Error("Duplicate field participant");
      const prior = actor(frame, "a0");
      if (prior) {
        last = prior.position;
        gate = Math.min(gate, distanceXZ(last, dugout(0)), distanceXZ(last, dugout(0, true)));
      }
      if (base && (!prior || distanceXZ(last, BASES[base]) > 0.03))
        throw new Error("Lost successful hitter");
      for (const player of frame.players) {
        if (player.id === "a1" || player.id === "a2") motions.add(player.id + "/" + player.motion);
        if (player.motion === "reset-stance") resets.add(player.role);
      }
    }
    for (const motion of [
      "a1/practice",
      "a1/walk",
      "a1/adjust-helmet",
      "a1/settle",
      "a1/prepare",
      "a2/practice",
    ])
      expect(motions.has(motion), motion).toBe(true);
    expect(resets).toEqual(new Set(["pitcher", "catcher", "umpire", "fielder"]));
    if (!base) {
      expect(gate).toBeLessThan(0.8);
      expect(
        Math.min(...[true, false].map((far) => distanceXZ(last, dugoutAisle(0, far, 1)))),
      ).toBeLessThan(0.5);
    }
    const frame = read();
    expect(clock.takeCompletion()).toBeUndefined();
    clock.tick(length / 80 + 1);
    expect(clock.takeCompletion()).toBe(play.eventKey);
    for (const player of read().players)
      expect(distanceXZ(actor(frame, player.id).position, player.position)).toBeLessThan(0.14);
    expect(read()).toEqual(sampleBroadcastIdle(play.after));
  }
});

it("never turns a legacy anonymous force-out into a runner travelling back to first", () => {
  const play = event(
    { ...game, baseLayout: [1, 1, 0], baseRunnerIds: [null, null, null] },
    { ...game, batterIndex: [1, 0], baseLayout: [1, 0, 1], baseRunnerIds: [null, null, null] },
    { kind: "fielder-choice", contact: "ground", forceBase: 2, bunt: true },
  );
  const exchange = createFieldTransition(play.after, play)!;
  const early = sampleFieldTransition(exchange, 0.12).players;
  const anon = early.filter((p) => p.anonymousRunner);
  expect(anon.some((p) => distanceXZ(p.position, BASES[1]) < 0.02)).toBe(true);
  expect(anon.some((p) => distanceXZ(p.position, BASES[3]) < 0.02)).toBe(true);
  expect(early.some((p) => p.id === "a0")).toBe(false);
  expect(new Set(anon.map((p) => p.id)).size).toBe(anon.length);
});

it("keeps the old half's last frame and resumes a paused change from that same point", () => {
  const play = event({ ...game, outs: 2 }, { ...game, atBat: 1, pitchKey: 1 });
  const { read, clock, state, length } = start(play, 6500);
  expect(actor(read(), "a0")).toBeDefined();
  clock.tick(length * 0.2);
  const leaving = read();
  clock.update({ ...state, paused: true });
  clock.tick(length * 3);
  expect(read()).toEqual(leaving);
  clock.update(state);
  clock.tick(length * 0.7);
  expect(actor(read(), "h0").motion).toBe("adjust-helmet");
  clock.tick(length * 0.11);
  expect(read()).toEqual(sampleBroadcastIdle(play.after));
});

it("keeps a pinch hitter in the box after the adjustment without replaying a prior plate appearance", () => {
  const play = event(
    game,
    { ...game, lineupOrder: [["pinch", "a1", "a2"], game.lineupOrder[1]] },
    {
      kind: "substitution",
      team: 0,
      substitution: "batter",
      playerOutId: "a0",
      playerInId: "pinch",
    },
  );
  expect(createFieldTransition(play.after, play)).toBeNull();
  expect(actor(sampleBroadcastPlay(play, 0.82), "pinch").motion).toBe("adjust-helmet");
  expect(actor(sampleBroadcastPlay(play, 0.92), "pinch").motion).toBe("settle");
  expect(actor(sampleBroadcastPlay(play, 0.999), "pinch")).toEqual(
    actor(sampleBroadcastPlay(play, 1), "pinch"),
  );
});
