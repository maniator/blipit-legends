import { expect, it } from "vitest";

import { sampleBroadcastIdle, sampleBroadcastPlay, sampleFieldTransition } from "./index";
import { type RoutineClock, sampleRoutines } from "./routines";
import { event, game, sequence } from "./transitionFixtures.testHelpers";
import type { BroadcastPlay } from "./types";

const pitch = (kind: "ball" | "foul" | "called-strike" | "swinging-strike", pitchKey = 3) =>
  event(
    game,
    { ...game, pitchKey },
    { kind, swung: kind === "swinging-strike" || kind === "foul" },
  );

function sample(play: BroadcastPlay, progress: number, overrides: Partial<RoutineClock> = {}) {
  const frame = sampleBroadcastPlay(play, progress);
  return sampleRoutines(frame, {
    play,
    progress,
    snapshot: play.after,
    speed: 6500,
    restMs: 0,
    ...overrides,
  });
}

it.each([1, 7])("stands the umpire up and changes slots continuously in inning %i", (inning) => {
  const change = sequence({ ...game, inning, outs: 2 }, { ...game, inning, atBat: 1 });
  const prior = change.source!.players.find((a) => a.role === "umpire")!;
  const next = change.snapshot.players.find((a) => a.role === "umpire")!;
  next.position = [-prior.position[0], 0, prior.position[2]];
  const at = (p: number) =>
    sampleRoutines(sampleFieldTransition(change, p), {
      play: change.play!,
      snapshot: change.snapshot,
      progress: 1,
      transitionProgress: p,
      restMs: 0,
      speed: 6500,
    }).players.find((a) => a.role === "umpire")!;
  expect(at(0.16).routine?.kind).toBe("mask");
  for (const t of [0.08, 0.32, 0.65, 0.91]) {
    const official = at(t);
    expect(official.motion).toBe("reset-stance");
    expect(official.motionProgress).toBeGreaterThanOrEqual(0.14);
    expect(official.motionProgress).toBeLessThanOrEqual(0.78);
    expect(official.routine?.kind).not.toBe("talk");
  }
  expect(at(0.5).motion).toBe("walk");
  expect(at(0.5).position[0]).toBeCloseTo(0, 4);
  expect(at(0.998).motionProgress).toBeGreaterThan(0.96);
  expect(at(1).position).toEqual(next.position);
});

it.each(["ball", "called-strike", "swinging-strike", "foul"] as const)(
  "limits a %s reaction to what is visible, then resets before the next pitch",
  (kind) => {
    const play = pitch(kind);
    const at = (p: number) => sample(play, p).players.find((x) => x.role === "batter")!;
    const reveal = kind === "foul" ? 0.67 : 0.38;
    expect(at(reveal - 0.001).routine).toBeUndefined();
    const reaction = at(reveal + 0.055);
    expect(reaction.routine?.kind).toBe(kind);
    expect(at(0.856).routine?.kind).toBeDefined();
    expect(at(0.856)).toEqual(at(0.856));
    expect(at(1).routine).toBeUndefined();
    for (const p of [0.2, 0.36, 0.61, 0.7, 0.91, 0.97]) {
      const original = sampleBroadcastPlay(play, p);
      const frame = sample(play, p);
      expect(frame.ball).toEqual(original.ball);
      expect(frame.phase).toBe(original.phase);
      for (const owner of original.players.filter((a) => a.hands?.holding))
        expect(frame.players.find((a) => a.id === owner.id)).toEqual(owner);
    }
  },
);

it("varies mechanics by identity and pitch with no changes on a live play, skip or reduced motion", () => {
  const routines = new Set<string>();
  for (let i = 1; i <= 32; i++) {
    const frame = sample(pitch("ball", i), 0.842);
    const batter = frame.players.find((a) => a.role === "batter")!;
    if (batter.routine) routines.add(batter.routine.kind);
  }
  for (const name of [
    "practice",
    "gloves",
    "helmet",
    "sleeve",
    "guard",
    "plate",
    "coach",
    "dugout",
  ])
    expect(routines.has(name), name).toBe(true);
  const hit = event(
    game,
    { ...game, batterIndex: [1, 0] },
    { kind: "groundout", contact: "ground", forceBase: 1 },
  );
  for (const p of [0.1, 0.35, 0.5, 0.7, 0.95]) {
    const live = sample(hit, p);
    expect(live.players.filter((a) => a.role !== "on-deck" && a.role !== "coach")).toEqual(
      sampleBroadcastPlay(hit, p).players.filter((a) => a.role !== "on-deck" && a.role !== "coach"),
    );
  }
  const play = pitch("foul");
  for (const config of [{ speed: 0 }, { speed: 2200 }, { reducedMotion: true }])
    expect(sample(play, 0.85, config)).toEqual(sampleBroadcastPlay(play, 0.85));
});

it("leaves all runner roots on the actual bases while each checks a coach at a different time", () => {
  const loaded = {
    ...game,
    baseLayout: [1, 1, 1],
    baseRunnerIds: ["a5", "a6", "a7"],
  } as typeof game;
  const play = event(loaded, { ...loaded, pitchKey: 9 }, { kind: "ball", swung: false });
  const frame = sampleBroadcastIdle(play.after);
  const clock = { snapshot: play.after, play, progress: 1, speed: 9000, restMs: 1350 };
  const actors = sampleRoutines(frame, clock).players.filter((a) => a.role === "runner");
  expect(actors.map((a) => a.position)).toEqual(
    frame.players.filter((a) => a.role === "runner").map((a) => a.position),
  );
  expect(actors.every((a) => a.routine?.kind === "check-coach")).toBe(true);
  expect(new Set(actors.map((a) => a.routine?.time)).size).toBe(3);
  expect(sampleRoutines(frame, { ...clock, restMs: 3100 }).players.some((a) => a.routine)).toBe(
    false,
  );
});

it("staggers the dugout and field only after ordinary pitches settle", () => {
  const play = pitch("called-strike");
  const actors = (t: number) => sample(play, t).players;
  expect(
    actors(0.42)
      .filter((a) => a.role === "fielder" || a.role === "reserve")
      .some((a) => a.routine),
  ).toBe(false);
  const settled = actors(0.774);
  expect(settled.find((a) => a.slot === "in-hole")?.routine?.kind).toBe("watch");
  const fielders = settled.filter((a) => a.role === "fielder");
  const moving = fielders.filter((a) => a.routine);
  expect(moving.length).toBeGreaterThan(0);
  expect(moving.length).toBeLessThan(fielders.length);
  expect(new Set(moving.map((a) => a.routine?.time)).size).toBeGreaterThan(1);
  expect(actors(0.997).some((a) => a.routine)).toBe(false);
});

it.each(["home-run", "flyout"] as const)(
  "keeps the bat in the carry hand through a late %s entrance",
  (kind) => {
    const change = sequence(
      { ...game, atBat: 1 },
      { ...game, atBat: 1, pitchKey: 15, batterIndex: [0, 1] },
      { kind, contact: "deep" },
    );
    const seen = new Set<string>();
    for (let i = 50; i < 100; i++) {
      const p = i / 100;
      const frame = sampleRoutines(sampleFieldTransition(change, p), {
        snapshot: change.snapshot,
        play: change.play!,
        speed: 6500,
        progress: 1,
        restMs: 0,
        transitionProgress: p,
      });
      const hitter = frame.players.find((a) => a.role === "on-deck")!;
      seen.add(hitter.motion);
      if (hitter.motion === "walk") expect(hitter.hands?.carryBat).toBe(true);
      expect(hitter.routine).toBeUndefined();
    }
    expect([...seen]).toEqual(["walk", "settle", "practice"]);
  },
);

it("uses the plate change to work equipment without overriding travel", () => {
  const change = sequence(game, { ...game, pitchKey: 4, batterIndex: [1, 0] });
  const seen = new Set<string>();
  for (let i = 0; i <= 100; i++) {
    const frame = sampleFieldTransition(change, i / 100);
    const sampled = sampleRoutines(frame, {
      snapshot: change.snapshot,
      play: change.play!,
      progress: 1,
      speed: 6500,
      restMs: 0,
      transitionProgress: i / 100,
    });
    for (const player of sampled.players) {
      if (player.routine) seen.add(player.routine.kind);
      if (player.motion === "walk" || player.motion === "run")
        expect(player.routine).toBeUndefined();
    }
  }
  for (const name of [
    "cap",
    "grip",
    "mound",
    "sign",
    "signal",
    "mask",
    "glove",
    "stretch",
    "shift",
  ])
    expect(seen.has(name), name).toBe(true);
});
