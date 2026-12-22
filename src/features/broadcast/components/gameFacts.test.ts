import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { makeState } from "@test/testHelpers";

import {
  battingLine,
  battingStat,
  finalInning,
  inningsPitched,
  ordinal,
  playerName,
  shortName,
} from "./gameFacts";
import { playerOfTheGame } from "./playerOfTheGame";
import { inkOn } from "./teamInk";

describe("names", () => {
  it.each([
    ["Marcus Okafor", "Okafor"],
    ["Rafael Ortiz Jr.", "Ortiz Jr."],
    ["Al III", "III"],
    ["Ichika", "Ichika"],
    ["  Jo  van  Dyk ", "Dyk"],
  ])("shortens %s to %s", (full, short) => expect(shortName(full)).toBe(short));

  it("prefers the custom name, then the generated roster, then the id", () => {
    const state = makeMatchupState();
    const [id] = state.lineupOrder[0];
    expect(playerName(state, 0, id)).toBe("Catcher");
    const named = { ...state, playerOverrides: [{ [id]: { nickname: " Eli Rivera " } }, {}] };
    expect(playerName(named as typeof state, 0, id)).toBe("Eli Rivera");
    expect(playerName(state, 0, "pl_unknown_player")).toBe("pl_unkno");
    expect(playerName(state, 0, null)).toBe("Runner");
  });
});

describe("numbers", () => {
  it.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [9, "9th"],
    [11, "11th"],
    [12, "12th"],
    [13, "13th"],
    [21, "21st"],
  ])("writes %i as %s", (n, text) => expect(ordinal(n)).toBe(text));

  it("counts innings pitched in thirds", () => {
    expect([0, 1, 3, 20].map(inningsPitched)).toEqual(["0.0", "0.1", "1.0", "6.2"]);
  });

  it("has no batting line before a completed plate appearance", () => {
    expect(battingLine(battingStat(makeMatchupState(), 0, "nobody"))).toBeNull();
  });

  it("labels a game that ended on the last out with the inning it ended in", () => {
    expect(finalInning(makeState({ inning: 10, atBat: 0, gameOver: true }))).toBe(9);
    expect(finalInning(makeState({ inning: 9, atBat: 1, gameOver: true }))).toBe(9);
    expect(finalInning(makeState({ inning: 10, atBat: 0 }))).toBe(10);
  });
});

describe("playerOfTheGame", () => {
  it("names someone on the winning side with a real line", () => {
    for (const seed of [3, 11, 29]) {
      const { final } = playGame(seed);
      const winner = final.score[0] > final.score[1] ? 0 : 1;
      // A star who was pinch-hit for ends the game on the bench.
      const names = [
        ...final.lineupOrder[winner],
        ...final.rosterBench[winner],
        ...final.rosterPitchers[winner],
      ].map((id) => playerName(final, winner, id));
      const star = playerOfTheGame(final);
      expect(names).toContain(star?.name);
      expect(star?.line).toMatch(/-for-|IP/);
    }
  });

  it("waits for the game to end", () => {
    expect(playerOfTheGame(makeState({ score: [3, 1] }))).toBeNull();
  });
});

describe("inkOn", () => {
  const luminance = (hex: string) =>
    [1, 3, 5]
      .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

  it("keeps team text at 4.5:1 on any team color", () => {
    for (let i = 0; i < 4096; i += 5) {
      const color = `#${[...i.toString(16).padStart(3, "0")].map((c) => c + c).join("")}`;
      const [a, b] = [luminance(color), luminance(inkOn(color))].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05), color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("accepts short hex and falls back to white for anything else", () => {
    expect(inkOn("#fff")).toBe("#000000");
    expect(inkOn("rebeccapurple")).toBe("#ffffff");
  });
});
