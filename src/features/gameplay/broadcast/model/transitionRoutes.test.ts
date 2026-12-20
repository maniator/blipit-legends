import { expect, it } from "vitest";

import { distanceXZ } from "./field";
import {
  type BroadcastFrame,
  broadcastPlayDuration,
  fieldTransitionDuration,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "./index";
import { onDeck } from "./sideline";
import { event, game, sequence } from "./transitionFixtures.testHelpers";

/** Check in world metres, including actors outside the automatic shot. */
function checkRoutes(sample: (p: number) => BroadcastFrame, seconds: number) {
  let minimum = Infinity;
  let closest = "";
  let peak = 0;
  let fenceGap = Infinity;
  let previous = sample(0).players;
  for (let i = 1; i <= 120; i++) {
    const players = sample(i / 120).players;
    for (const [index, player] of players.entries()) {
      if (player.role === "fielder") {
        const x = Math.abs(player.position[0]),
          z = player.position[2];
        const along = (x + z) * Math.SQRT1_2;
        const outside = (x - z) * Math.SQRT1_2;
        fenceGap = Math.min(fenceGap, Math.max(33.9 - along, 1.88 - outside, along - 57.05));
      }
      const prior = previous.find((p) => p.team === player.team && p.id === player.id);
      if (prior)
        peak = Math.max(peak, (distanceXZ(prior.position, player.position) * 120) / seconds);
      for (let j = 0; j < index; j++) {
        const other = players[j];
        if (other.id === player.id && other.team === player.team)
          throw new Error("Duplicate " + player.id);
        const distance = distanceXZ(player.position, other.position);
        if (distance < minimum) {
          minimum = distance;
          closest = player.id + " and " + other.id + " at frame " + i;
        }
      }
    }
    previous = players;
  }
  expect(minimum, closest).toBeGreaterThan(0.62);
  expect(peak).toBeLessThan(9);
  expect(fenceGap, "clear the bullpen screen").toBeGreaterThan(0.35);
}

it.each([0, 1] as const)(
  "keeps team %d retiring hitters clear of the plate crew and the next batter",
  (atBat) => {
    const before = { ...game, atBat };
    const after = { ...before, batterIndex: [1, 1] as [number, number] };
    const deep = sequence(before, after, { kind: "flyout", contact: "deep" });
    expect(fieldTransitionDuration(6500, deep)).toBeGreaterThan(2500);
    for (const transition of [
      deep,
      sequence(before, after),
      sequence(before, after, { kind: "home-run", contact: "deep" }),
      sequence(before, after, { kind: "groundout", contact: "ground", forceBase: 1 }),
    ]) {
      checkRoutes(
        (p) => sampleFieldTransition(transition, p),
        fieldTransitionDuration(6500, transition) / 1000,
      );
    }
  },
);

it.each([0, 1] as const)(
  "keeps the warm-up circle clear for both boxes and four scorers on side %d",
  (atBat) => {
    const before = { ...game, atBat };
    const after = { ...before, batterIndex: [1, 1] as [number, number] };
    const loaded = sequence(
      { ...before, baseLayout: [1, 1, 1], baseRunnerIds: ["r1", "r2", "r3"] },
      { ...after, score: atBat ? [0, 4] : [4, 0] },
      { kind: "home-run", contact: "deep" },
    );
    const boxes = [-1, 1].map((side) => {
      const tr = sequence(before, after);
      const batter = tr.source!.players.find((player) => player.role === "batter")!;
      batter.position = [side * 3.15, 0, -2.93];
      return tr;
    });
    for (const tr of [...boxes, loaded]) {
      const retired = tr.source!.players.filter((p) => p.role === "batter" || p.role === "runner");
      expect(retired).toHaveLength(tr === loaded ? 4 : 1);
      let clearance = Infinity;
      checkRoutes(
        (p) => {
          const frame = sampleFieldTransition(tr, p);
          for (const player of frame.players) {
            if (retired.some((old) => old.id === player.id && old.team === player.team))
              clearance = Math.min(clearance, distanceXZ(player.position, onDeck(atBat)));
          }
          return frame;
        },
        fieldTransitionDuration(6500, tr) / 1000,
      );
      expect(clearance).toBeGreaterThan(2.4);
    }
  },
);

it.each([0, 1] as const)("orders scoring traffic at the plate and team %d's near gate", (atBat) => {
  const before = { ...game, atBat };
  const after = { ...before, batterIndex: [1, 1] as [number, number] };
  const [first, second, last] = game.lineupOrder[atBat].slice(6);
  const hitter = game.lineupOrder[atBat][0];
  const score = (runs: number): [number, number] => (atBat ? [0, runs] : [runs, 0]);
  const loaded: typeof game = {
    ...before,
    baseLayout: [1, 1, 1],
    baseRunnerIds: [first, second, last],
  };
  const third: typeof game = {
    ...before,
    baseLayout: [0, 0, 1],
    baseRunnerIds: [null, null, last],
  };
  for (const tr of [
    sequence(
      loaded,
      { ...after, score: score(3), baseLayout: [0, 1, 0], baseRunnerIds: [null, hitter, null] },
      { kind: "double", contact: "line" },
    ),
    sequence(
      loaded,
      { ...after, score: score(2), baseLayout: [1, 1, 0], baseRunnerIds: [hitter, first, null] },
      { kind: "single", contact: "line" },
    ),
    sequence(
      loaded,
      { ...after, score: score(1), baseLayout: [1, 1, 1], baseRunnerIds: [hitter, first, second] },
      { kind: "walk", intentional: false },
    ),
    sequence(third, { ...after, score: score(1), outs: 1 }, { kind: "flyout", contact: "deep" }),
  ]) {
    checkRoutes((p) => sampleFieldTransition(tr, p), fieldTransitionDuration(6500, tr) / 1000);
  }
});

it.each([0, 1] as const)(
  "keeps a replacement on team %d clear of the coach and plate crew",
  (team) => {
    const before = { ...game, atBat: team };
    for (const playerOutId of game.lineupOrder[team].slice(0, 3)) {
      const lineupOrder: typeof game.lineupOrder = [...game.lineupOrder];
      lineupOrder[team] = lineupOrder[team].map((id) => (id === playerOutId ? "bench" : id));
      const play = event(
        before,
        { ...before, lineupOrder },
        { kind: "substitution", team, substitution: "batter", playerInId: "bench", playerOutId },
      );
      checkRoutes((p) => sampleBroadcastPlay(play, p), broadcastPlayDuration(6500, play) / 1000);
    }
  },
);

it.each([0, 1] as const)(
  "routes shifted infielders and outfielders around the loaded corner and net on team %d",
  (team) => {
    const atBat = team ? 0 : 1;
    const offense = game.lineupOrder[atBat];
    const hands: typeof game.handednessByTeam = [{}, {}];
    hands[atBat] = { [offense[8]]: team ? "L" : "R" };
    const before: typeof game = {
      ...game,
      atBat,
      handednessByTeam: hands,
      batterIndex: [8, 8],
      lineupPositions: [game.lineupPositions[1], game.lineupPositions[1]],
      defensiveShift: true,
      baseLayout: [1, 1, 1],
      baseRunnerIds: [offense[7], offense[6], offense[5]],
    };
    for (const slot of team ? [2, 7] : [4, 5]) {
      const lineupOrder: typeof game.lineupOrder = [...before.lineupOrder];
      const playerOutId = before.lineupOrder[team][slot];
      lineupOrder[team] = lineupOrder[team].map((id) => (id === playerOutId ? "bench" : id));
      const play = event(
        before,
        { ...before, lineupOrder },
        { kind: "substitution", team, substitution: "batter", playerInId: "bench", playerOutId },
      );
      checkRoutes((p) => sampleBroadcastPlay(play, p), broadcastPlayDuration(6500, play) / 1000);
    }
  },
);

it.each([0, 1] as const)("avoids the corner coaches and the battery at team %d's gates", (team) => {
  const before = { ...game, atBat: team === 1 ? (0 as const) : (1 as const) };
  for (const playerOutId of game.lineupOrder[team].slice(0, 8)) {
    const lineupOrder: typeof game.lineupOrder = [...game.lineupOrder];
    lineupOrder[team] = lineupOrder[team].map((id) => (id === playerOutId ? "new" : id));
    const play = event(
      before,
      { ...before, lineupOrder },
      { kind: "substitution", team, substitution: "batter", playerInId: "new", playerOutId },
    );
    checkRoutes((p) => sampleBroadcastPlay(play, p), 11.7);
  }
});

it("retains the actual battery after the final third out rolls the game into the next half", () => {
  const ending = sequence(
    { ...game, inning: 9, outs: 2 },
    {
      ...game,
      atBat: 1,
      inning: 9,
      score: [2, 3],
      gameOver: true,
    },
  );
  expect(ending.snapshot.victoryLine?.slice(0, 2)).toMatchObject([
    { id: "starterH", slot: "P" },
    { id: "h0", slot: "C" },
  ]);
  checkRoutes((p) => sampleFieldTransition(ending, p), 9);
});

it("stages the walk-off group from the on-deck circle and dugout gates", () => {
  const ending = sequence(
    { ...game, inning: 10, atBat: 1 },
    {
      ...game,
      atBat: 1,
      inning: 10,
      score: [2, 3],
      gameOver: true,
    },
    { kind: "home-run", contact: "deep" },
  );
  checkRoutes((p) => sampleFieldTransition(ending, p), 9);
});
