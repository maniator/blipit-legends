import type { State } from "@feat/gameplay/context/gameStateTypes";
import { BATTING_POSITIONS } from "@shared/utils/roster";
import { describe, expect, it } from "vitest";

import { makeNewEngineTeams, startNewEngineGame } from "@test/helpers/newEngine";

import { withNineSpots } from "./lineups";

const fresh = startNewEngineGame().view();

/** The away team, as it takes the field after `change`. */
const fix = (change: (state: State) => Partial<State>) => {
  const fixed = withNineSpots({ ...fresh, ...change(fresh) });
  const spots = Object.fromEntries(
    fixed.lineupOrder[0].map((id, i) => [id, fixed.lineupPositions[0][i]]),
  );
  return { order: fixed.lineupOrder[0], spots, bench: fixed.rosterBench[0] };
};
const away = <T>(value: T, [, home]: [T, T]): [T, T] => [value, home];
const nineSpots = [...BATTING_POSITIONS].sort();

describe("putting nine batters at nine spots", () => {
  it("leaves a proper team as it is", () => {
    expect(withNineSpots(fresh)).toEqual(fresh);
  });

  it("moves the second shortstop behind the plate when there is no catcher", () => {
    const { order, spots } = fix(({ lineupPositions }) => ({
      lineupPositions: away(
        ["SS", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"],
        lineupPositions,
      ),
    }));
    expect(order).toEqual(fresh.lineupOrder[0]);
    expect(spots).toMatchObject({ A1: "SS", A5: "C", A2: "1B" });
    expect(Object.values(spots).sort()).toEqual(nineSpots);
  });

  it("keeps the second shortstop in the order when a catcher is on the bench", () => {
    const { order, spots, bench } = fix(({ lineupPositions, playerOverrides: [a, h] }) => ({
      lineupPositions: away(
        ["SS", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"],
        lineupPositions,
      ),
      playerOverrides: [{ ...a, "A-bench1": { ...a["A-bench1"], position: "C" } }, h],
    }));
    expect(order).toEqual(fresh.lineupOrder[0]);
    expect(spots).toMatchObject({ A1: "SS", A5: "C" });
    expect(bench).toEqual(fresh.rosterBench[0]);
  });

  it("finds a spot for everybody where none is known", () => {
    const { spots } = fix(({ lineupPositions, playerOverrides }) => ({
      lineupPositions: away<string[]>([], lineupPositions),
      playerOverrides: away({}, playerOverrides),
    }));
    expect(Object.values(spots).sort()).toEqual(nineSpots);
  });

  it("sends a tenth batter to the bench, and fills a gap from it", () => {
    const ten = fix(({ lineupOrder, lineupPositions }) => ({
      lineupOrder: away(["extra", ...lineupOrder[0]], lineupOrder),
      lineupPositions: away(["", ...lineupPositions[0]], lineupPositions),
    }));
    expect(ten.order).toEqual(fresh.lineupOrder[0]);
    expect(ten.bench).toContain("extra");

    const eight = fix(({ lineupOrder, lineupPositions }) => ({
      lineupOrder: away(lineupOrder[0].slice(0, 8), lineupOrder),
      lineupPositions: away(lineupPositions[0].slice(0, 8), lineupPositions),
    }));
    expect(eight.order).toEqual([...fresh.lineupOrder[0].slice(0, 8), "A-bench1"]);
    expect(eight.spots["A-bench1"]).toBe("DH");
    expect(eight.bench).toEqual(["A-bench2", "A-bench3"]);
  });

  it("lets a starting pitcher who bats only bat", () => {
    const { spots } = fix(({ lineupOrder }) => ({
      lineupOrder: away(["A-arm1", ...lineupOrder[0].slice(1)], lineupOrder),
    }));
    expect(spots).toMatchObject({ "A-arm1": "DH", A9: "C" });
  });
});

describe("teams that no editor would make", () => {
  const { lineupOrder, rosterBench, rosterPitchers } = makeNewEngineTeams();

  it.each([
    [
      "a player twice in the lineup",
      { lineupOrder: [["A1", "A1", ...lineupOrder[0].slice(2)], lineupOrder[1]] },
    ],
    [
      "the starting pitcher on the bench",
      { rosterBench: [["A-arm1", ...rosterBench[0]], rosterBench[1]] },
    ],
    [
      "a pitcher listed twice",
      { rosterPitchers: [[...rosterPitchers[0], "A-arm2"], rosterPitchers[1]] },
    ],
    [
      "a reliever in the lineup",
      { lineupOrder: [["A-arm2", ...lineupOrder[0].slice(1)], lineupOrder[1]] },
    ],
    ["one pitcher", { rosterPitchers: [["A-arm1"], rosterPitchers[1]] }],
    ["nobody on the bench", { rosterBench: [[], rosterBench[1]] }],
  ])("play a whole game with %s", (_, payload) => {
    const game = startNewEngineGame(7, payload);
    game.playOut();
    expect(game.view().gameOver).toBe(true);
    expect(new Set(game.view().slotHistory![0].flat()).size).toBeGreaterThanOrEqual(9);
  });
});
