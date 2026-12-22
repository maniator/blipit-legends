import { readingText } from "@feat/gameplay/context/pitchLocation";
import { expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

it("every pitch of a game has the engine's own speed and kind, bunts too", () => {
  const game = startNewEngineGame(5);
  let pitches = 0;
  game.playOut(() => {
    const pitch = game.view().atBatPitches!.at(-1)!;
    if (pitch.outcome === "intentional_walk") {
      expect(pitch.reading).toBeUndefined();
      return;
    }
    pitches++;
    // The note about the same pitch, for whoever tries the engine out, says the same.
    const note = game.session().notes.find(({ pitchKey }) => pitchKey === pitch.pitchKey);
    if (note)
      expect(pitch.reading).toEqual({ pitch: note.pitch, milesPerHour: note.milesPerHour });
    expect(pitch.reading!.milesPerHour).toBeGreaterThan(60);
    expect(pitch.reading!.milesPerHour).toBeLessThan(106);
    if (!pitch.bunt) expect(pitch.reading!.pitch).toBe(pitch.pitchType);
  });
  expect(pitches).toBeGreaterThan(150);
});

it("reads like a scoreboard", () => {
  expect(readingText({ pitch: "fastball", milesPerHour: 94 })).toBe("94 mph Fastball");
});
