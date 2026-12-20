import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { expect, it } from "vitest";

import type { TeamWithRoster } from "@storage/types";

import { walkupLine } from "./walkup";

const card = createFreshGameState(["ct_away", "ct_home"]);
card.lineupOrder[0] = ["a", "b", "c", "d", "e"];
card.batterIndex[0] = 4;
card.lineupPositions[0][4] = "CF";
card.pitchKey = 23;
const roster = (jerseyNumber?: number, name = "José Peña") =>
  ({
    id: "ct_away",
    roster: { lineup: [{ id: "e", name, position: "LF", jerseyNumber }] },
  }) as TeamWithRoster;

it("uses the active assignment and real uniform instead of the fifth spot or natural position", () => {
  const reading = new Map([["José Peña", "Ho-zay Pen-ya"]]);
  expect(walkupLine(card, [roster(42)], reading)).toEqual({
    text: "Now batting, center fielder, number 42, Ho-zay Pen-ya.",
    name: "Ho-zay Pen-ya",
  });
  expect(walkupLine(card, [roster(0)], reading, true)?.text).toBe(
    "Pinch hitting, number 0, Ho-zay Pen-ya.",
  );
  expect(walkupLine(card, [roster()])?.text).toBe("Now batting, center fielder, José Peña.");
  expect(walkupLine(card, [roster(-1)])?.text).not.toContain("number");
});

it("never announces a placeholder, a stale team, a player ID, or a batter after the final out", () => {
  expect(walkupLine(card, [])).toBeUndefined();
  expect(walkupLine(card, [roster(27, "Player 5")])).toBeUndefined();
  expect(walkupLine(card, [roster(27, "e")])).toBeUndefined();
  expect(walkupLine({ ...card, atBat: 1 }, [roster(27)])).toBeUndefined();
  expect(walkupLine({ ...card, gameOver: true }, [roster(27)])).toBeUndefined();
});
