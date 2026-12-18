import { Group, Scene } from "three";
import { expect, it, vi } from "vitest";

import {
  createBroadcastSnapshot,
  createFieldTransition,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "../model";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { ActorPool } from "./actorPool";
import { shotPose } from "./cameraDirector";

it("signals a called strike after the catch and before the return throw", () => {
  const strike = event(game, { ...game, strikes: 1 }, { kind: "called-strike", swung: false });
  const signal = (p: number) =>
    sampleBroadcastPlay(strike, p).players.find((a) => a.role === "umpire")!;
  expect(signal(0.36).motion).toBe("idle");
  expect(signal(0.48).motion).toBe("call");
  expect(signal(0.48).motionProgress).toBeGreaterThan(0.4);
  expect(signal(0.61).motion).toBe("idle");
  const third = event(
    { ...game, strikes: 2 },
    { ...game, outs: 1 },
    { kind: "strikeout", swung: false },
  );
  expect(sampleBroadcastPlay(third, 0.36).players.find((a) => a.role === "umpire")?.motion).toBe(
    "idle",
  );
  expect(sampleBroadcastPlay(third, 0.47).players.find((a) => a.role === "umpire")?.motion).toBe(
    "call",
  );
  expect(sampleBroadcastPlay(third, 0.66).players.find((a) => a.role === "umpire")?.motion).toBe(
    "idle",
  );
  const ball = event(game, { ...game, balls: 1 }, { kind: "ball", swung: false });
  expect(sampleBroadcastPlay(ball, 0.48).players.find((a) => a.role === "umpire")?.motion).toBe(
    "idle",
  );
});

it("resets at a distinct pace in the box and behind the plate, freezing on pause", () => {
  const tracks = new Map<string, number[]>();
  const pool = new ActorPool(new Scene(), {
    createCharacter: ({ role }: { role: string }) => ({
      group: new Group(),
      dispose: vi.fn(),
      setAnimation: (action: string, p: number) => {
        if (action === "idle") tracks.set(role, [...(tracks.get(role) ?? []), p]);
      },
    }),
    dispose: vi.fn(),
  });
  const frame = sampleBroadcastIdle(createBroadcastSnapshot(game));
  // On-deck actors use the same rig as the hitter in the box.
  frame.players = frame.players.filter((p) => p.role !== "on-deck");
  for (const p of [0.05, 0.4, 0.4]) pool.update(frame, p);
  const roles = ["pitcher", "catcher", "batter"];
  expect(new Set(roles.map((role) => tracks.get(role)?.[0])).size).toBe(3);
  for (const role of roles) {
    const motion = tracks.get(role)!;
    expect(motion[0]).not.toBe(motion[1]);
    expect(motion[1]).toBe(motion[2]);
  }
  pool.dispose();
});

it("cuts to different spectator sections over six breaks without changing the game", () => {
  const targets = new Set<string>();
  for (let half = 0; half < 6; half++) {
    const inning = Math.floor(half / 2) + 1;
    const atBat = half % 2 === 0 ? 0 : 1;
    const after = {
      ...game,
      inning: inning + atBat,
      atBat: atBat === 0 ? (1 as const) : (0 as const),
    };
    const play = event({ ...game, inning, atBat, outs: 2 }, after);
    const transition = createFieldTransition(play.after, play)!;
    const sample = () => {
      const frame = sampleFieldTransition(transition, 0.5);
      return shotPose("presentation", frame.ball, frame.players, play.kind, frame.transition);
    };
    const pose = sample();
    expect(sample()).toEqual(pose);
    targets.add(pose.target.join(","));
  }
  expect(targets.size).toBe(6);
});
