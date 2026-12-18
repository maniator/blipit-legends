import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { expect, it } from "vitest";

import { BASES, distanceXZ, HOME } from "./field";
import { type BroadcastPlay, createBroadcastSnapshot, sampleBroadcastPlay } from "./index";

const before = createBroadcastSnapshot({
  ...createFreshGameState(["A", "B"]),
  baseLayout: [1, 0, 0],
  baseRunnerIds: ["R", null, null],
});
const pitch: BroadcastPlay = {
  kind: "called-strike",
  before,
  after: before,
  eventKey: "1",
  swung: false,
  contact: "fly",
  intentionalWalk: false,
  halfChanged: false,
  walkOff: false,
};

it("shows a lead and returns on a take without changing the occupied base", () => {
  const runner = (p: number) =>
    sampleBroadcastPlay(pitch, p).players.find((p) => p.role === "runner")!;
  expect(runner(0).position).toEqual(BASES[1]);
  expect(distanceXZ(runner(0.23).position, BASES[1])).toBeGreaterThan(1);
  expect(distanceXZ(runner(0.23).position, BASES[2])).toBeLessThan(27);
  expect(runner(0.96).position).toEqual(BASES[1]);
  expect(before.players.find((p) => p.role === "runner")?.position).toEqual(BASES[1]);
});

it("keeps the outgoing pitcher on screen while the reliever walks on", () => {
  const original = before.players.find((p) => p.role === "pitcher")!;
  const changed = before.players.map((p) => (p === original ? { ...p, id: "new-pitcher" } : p));
  const play: BroadcastPlay = {
    ...pitch,
    kind: "substitution",
    after: { ...before, players: changed },
  };
  const actors = sampleBroadcastPlay(play, 0.48).players.filter((p) => p.role === "pitcher");
  expect(actors).toHaveLength(2);
  expect(actors.every((p) => p.motion === "walk")).toBe(true);
  expect(distanceXZ(actors[0].position, actors[1].position)).toBeGreaterThan(1);
  expect(sampleBroadcastPlay(play, 1).players.some((p) => p.id === original.id)).toBe(false);
});

it("touches home before celebrating a homer and separates the scoring runners", () => {
  const play: BroadcastPlay = {
    ...pitch,
    kind: "home-run",
    swung: true,
    after: { ...before, players: [], score: [2, 0] },
  };
  for (const p of [0.62, 0.77, 0.93, 0.96, 0.99]) {
    const { players } = sampleBroadcastPlay(play, p);
    const batter = players.find((p) => p.role === "batter")!;
    const runner = players.find((p) => p.role === "runner")!;
    expect(distanceXZ(batter.position, runner.position)).toBeGreaterThan(0.7);
    if (p >= 0.96) {
      expect(batter.position).toEqual(HOME);
      expect(batter.motion).toBe("celebrate");
    }
  }
});
