import type { PitchNote } from "@feat/gameplay/context/newEngine";
import { describe, expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

import { nextSwing } from "./pitchNotes";

/** A finished game with the notes about all of its pitches. */
const playNoted = (seed: number) => {
  const game = startNewEngineGame(seed);
  const notes = new Map<number, PitchNote>();
  game.playOut(() => {
    for (const note of game.session().notes) notes.set(note.pitchKey, note);
  });
  return { game, notes: [...notes.values()] };
};

describe("notes about pitches", () => {
  const { game, notes } = playNoted(3);

  it("has one for every pitch of a game", () => {
    const thrown = game.view().pitcherGameLog.flat();
    const pitches = thrown.reduce((sum, { pitchesThrown }) => sum + pitchesThrown, 0);
    expect(notes).toHaveLength(pitches);
  });

  it("tells a swing exactly where the call needs one", () => {
    for (const { swing, result, offTheBat } of notes) {
      const swung = ["swingingStrike", "foul", "inPlay"].includes(result);
      expect(swing !== null, result).toBe(swung);
      if (result === "inPlay") expect(offTheBat).not.toBeNull();
      if (!swung) expect(offTheBat).toBeNull();
    }
  });

  it("aims the bat where the batter saw the ball", () => {
    const swings = notes.filter(({ swing }) => swing && !swing.bunt);
    expect(swings.length).toBeGreaterThan(50);
    for (const { swing, seen } of swings) expect(swing).toMatchObject({ aim: seen });
  });

  it("times the swing at the pitch that was thrown, so that it explains hits and misses", () => {
    /** How far off the bat was, where 1 is as far as it can be and still touch the ball. */
    const offBy = ({ swing, crossed }: PitchNote): number => {
      if (!swing || swing.bunt) return 0;
      const { aim, lateMs } = swing;
      return Math.hypot((aim.y - crossed.y) / 0.525, (aim.x - crossed.x) / 1.1, lateMs / 40);
    };
    const strikes = notes.filter(
      ({ swing, crossed: { x, y } }) => swing && Math.abs(x) < 1 && Math.abs(y) < 1,
    );
    const missed = strikes.filter(({ result }) => result === "swingingStrike").map(offBy);
    const touched = strikes.filter(({ result }) => result !== "swingingStrike").map(offBy);
    expect(missed.length).toBeGreaterThan(5);
    // A style or two strikes change the reach of the bat a little.
    expect(Math.min(...missed)).toBeGreaterThan(0.9);
    expect(Math.max(...touched)).toBeLessThan(1.5);
  });

  it("leaves the game it looks into alone", () => {
    const { running } = startNewEngineGame(3).session();
    const before = structuredClone(running.game);
    nextSwing(running.game);
    expect(running.game).toEqual(before);
  });
});
