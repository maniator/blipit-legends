import { expect, it } from "vitest";

import { distanceXZ } from "./field";
import {
  type BroadcastFrame,
  fieldTransitionDuration,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "./index";
import { event, game, sequence } from "./transitionFixtures.testHelpers";

/** Check in world metres, including actors outside the automatic shot. */
function checkRoutes(sample: (p: number) => BroadcastFrame, seconds: number) {
  let minimum = Infinity;
  let closest = "";
  let peak = 0;
  let previous = sample(0).players;
  for (let i = 1; i <= 120; i++) {
    const players = sample(i / 120).players;
    for (const [index, player] of players.entries()) {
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
