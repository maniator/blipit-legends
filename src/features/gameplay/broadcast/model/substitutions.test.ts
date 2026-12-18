import { expect, it } from "vitest";

import { BASES, distanceXZ, MOUND } from "./field";
import { broadcastPlayDuration, sampleBroadcastIdle, sampleBroadcastPlay } from "./index";
import { bullpen, dugout } from "./sideline";
import { event, game } from "./transitionFixtures.testHelpers";

const change = (team: 0 | 1, id: string) =>
  ({
    kind: "substitution",
    substitution: "batter",
    team,
    playerOutId: id,
    playerInId: "new",
  }) as const;

it("follows the actual reliever out of the correct bullpen to the rubber", () => {
  const play = event(
    game,
    { ...game, activePitcherIdx: [0, 1] },
    {
      kind: "substitution",
      substitution: "pitcher",
      team: 1,
      playerInId: "reliefH",
      playerOutId: "starterH",
    },
  );
  expect(play.substitutionRole).toBe("pitcher");
  const find = (p: number, id: string) =>
    sampleBroadcastPlay(play, p).players.find((actor) => actor.id === id)!;
  expect(find(0, "reliefH").position).toEqual(bullpen(1));
  expect(find(0, "starterH").position).toEqual(MOUND);
  expect(find(0.045, "reliefH").hands?.throwing?.[1]).toBeGreaterThan(1.8);
  expect(find(0.25, "reliefH").motion).toBe("run");
  expect(find(0.55, "reliefH").motion).toBe("walk");
  expect(find(0.91, "reliefH")).toMatchObject({ position: MOUND, motion: "stretch" });
  expect(sampleBroadcastPlay(play, 0.91).players.every((p) => !p.hands?.holding)).toBe(true);
  expect(find(0.8, "starterH").position[0]).toBeLessThan(-8);
  expect(find(1, "reliefH").position).toEqual(MOUND);
  expect(sampleBroadcastPlay(play, 1)).toEqual(sampleBroadcastIdle(play.after));
  expect(broadcastPlayDuration(6500, play)).toBeGreaterThan(10000);
  expect(broadcastPlayDuration(0, play)).toBe(0);
  expect(broadcastPlayDuration(700, play)).toBeLessThan(700);
});

it("brings the pinch hitter into the box as the original hitter walks away", () => {
  const play = event(
    game,
    { ...game, lineupOrder: [["new", "a1"], game.lineupOrder[1]] },
    change(0, "a0"),
  );
  expect(play.substitutionRole).toBe("batter");
  expect(sampleBroadcastPlay(play, 0).players.find((p) => p.id === "new")?.position).toEqual(
    dugout(0),
  );
  const frame = sampleBroadcastPlay(play, 0.5);
  const incoming = frame.players.find((p) => p.id === "new")!;
  const old = frame.players.find((p) => p.id === "a0")!;
  expect(frame.transition?.focus).toEqual(incoming.position);
  expect(incoming.hands?.carryBat).toBe(true);
  expect(distanceXZ(incoming.position, old.position)).toBeGreaterThan(1);
});

it("replaces the runner only when the authoritative runner ID changes", () => {
  const before = {
    ...game,
    baseLayout: [1, 0, 0],
    baseRunnerIds: ["a2", null, null],
  } as typeof game;
  const after = {
    ...before,
    lineupOrder: [["a0", "a1", "new"], game.lineupOrder[1]],
  } as typeof game;
  const play = event(before, { ...after, baseRunnerIds: ["new", null, null] }, change(0, "a2"));
  expect(play.substitutionRole).toBe("runner");
  const mid = sampleBroadcastPlay(play, 0.45);
  expect(mid.players.filter((p) => p.role === "runner")).toHaveLength(2);
  expect(sampleBroadcastPlay(play, 1).players.find((p) => p.id === "new")).toMatchObject({
    position: BASES[1],
    role: "runner",
    base: 1,
  });
  const lineup = event(before, after, change(0, "a2"));
  expect(lineup.substitutionRole).toBe("lineup");
  expect(sampleBroadcastPlay(lineup, 0.5).players.find((p) => p.id === "a2")?.position).toEqual(
    BASES[1],
  );
});

it("changes the assigned defender and preserves identities when shifting", () => {
  const defense = game.lineupOrder[1].map((id) => (id === "h4" ? "new" : id));
  const play = event(
    game,
    { ...game, lineupOrder: [game.lineupOrder[0], defense] },
    change(1, "h4"),
  );
  expect(play.substitutionRole).toBe("defense");
  const mid = sampleBroadcastPlay(play, 0.42);
  expect(mid.players.filter((p) => p.slot === "SS")).toHaveLength(2);
  expect(sampleBroadcastPlay(play, 1).players.find((p) => p.slot === "SS")?.id).toBe("new");
  const shift = event(game, { ...game, defensiveShift: true }, { kind: "shift", shifted: true });
  const positions = [0, 0.5, 1].map(
    (p) => sampleBroadcastPlay(shift, p).players.find((a) => a.id === "h4")!.position,
  );
  expect(distanceXZ(positions[0], positions[1])).toBeCloseTo(2.5);
  expect(distanceXZ(positions[0], positions[2])).toBeCloseTo(5);
});
