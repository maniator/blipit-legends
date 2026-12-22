import type { PitchEvent, PlayEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { ClassicPace } from "./classicCues";
import { classicCues, isRally } from "./classicCues";

const NORMAL: ClassicPace = { speed: 700, managedTeam: null };
const FAST: ClassicPace = { speed: 150, managedTeam: null };
const games = [3, 4, 5, 6].map((seed) => playGame(seed).events);
const events = games.flat();
const pitches = events.filter((event): event is PitchEvent => event.kind === "pitch");
const organ = (event: PlayEvent, pace = NORMAL) => classicCues(event, pace).organ;
const crowd = (event: PlayEvent, pace = NORMAL) => classicCues(event, pace).crowd;

describe("what the park answers in Classic", () => {
  it("plays the stretch once a game, in the middle of the seventh, at every speed but Instant", () => {
    for (const game of games)
      for (const pace of [NORMAL, FAST]) {
        const stretches = game.filter((event) => organ(event, pace)?.piece === "stretch");
        expect(stretches).toHaveLength(1);
        const [{ before, after }] = stretches;
        expect([before.inning, before.atBat, after.inning, after.atBat]).toEqual([7, 0, 7, 1]);
      }
  });

  it("plays rally music only in a real rally of the home side", () => {
    const rallies = events.filter((event) =>
      ["charge", "clap", "tension"].includes(organ(event)?.piece ?? ""),
    );
    expect(rallies.length).toBeGreaterThan(0);
    rallies.forEach(({ after }) => {
      expect(after.atBat).toBe(1);
      expect(Boolean(after.baseLayout[1] || after.baseLayout[2])).toBe(true);
      expect(isRally(after)).toBe(true);
    });
  });

  it("knows a rally from a blowout, an empty bag and the visitors' half", () => {
    const [{ before }] = pitches;
    const rally = { ...before, atBat: 1 as const, score: [3, 2] as [number, number], baseLayout: [0, 1, 0] as [number, number, number] }; // prettier-ignore
    expect(isRally(rally)).toBe(true);
    expect(isRally({ ...rally, score: [9, 2] })).toBe(false);
    expect(isRally({ ...rally, score: [2, 9] })).toBe(false);
    expect(isRally({ ...rally, baseLayout: [1, 0, 0] })).toBe(false);
    expect(isRally({ ...rally, atBat: 0 })).toBe(false);
    expect(isRally({ ...rally, gameOver: true })).toBe(false);
  });

  it("celebrates for the home side only", () => {
    pitches
      .filter(({ battingTeam }) => battingTeam === 0)
      .forEach((event) => expect(["homerun", "run"]).not.toContain(organ(event)?.piece));
    const blasts = pitches.filter(({ result, endsGame }) => result === "homerun" && !endsGame);
    expect(blasts.length).toBeGreaterThan(0);
    blasts.forEach((event) => {
      expect(organ(event)?.piece === "homerun").toBe(event.battingTeam === 1);
      expect(crowd(event)).toMatchObject({ reaction: "roar", favors: event.battingTeam });
    });
  });

  it("ends the game gladly when the home side, or the user's, has won", () => {
    games.forEach((game) => {
      const last = game.filter((event) => "endsGame" in event && event.endsGame);
      expect(last).toHaveLength(1);
      const [end] = last;
      const winner = end.after.score[1] > end.after.score[0] ? 1 : 0;
      const tune = (managedTeam: ClassicPace["managedTeam"]) =>
        organ(end, { speed: 700, managedTeam })?.piece;
      expect(tune(null)).toBe(winner === 1 ? "victory" : "postgame");
      expect(tune(winner)).toBe("victory");
      expect(tune(winner === 1 ? 0 : 1)).toBe("postgame");
    });
  });

  it("says nothing about a pitch that settles nothing, and nothing at all at Instant", () => {
    pitches
      .filter(({ result }) => !result)
      .forEach((event) => expect(classicCues(event, NORMAL)).toEqual({ crowd: null, organ: null }));
    events.forEach((event) =>
      expect(classicCues(event, { speed: 0, managedTeam: 1 })).toEqual({
        crowd: null,
        organ: null,
      }),
    );
  });

  it("keeps to the big moments at Fast", () => {
    const pieces = new Set(events.map((event) => organ(event, FAST)?.piece));
    expect([...pieces].filter(Boolean).sort()).toEqual(
      ["homerun", "postgame", "stretch", "victory"].filter((piece) => pieces.has(piece as never)),
    );
  });

  it("gives the same game the same music", () => {
    const again = playGame(3).events;
    expect(again.map((event) => organ(event))).toEqual(games[0].map((event) => organ(event)));
  });
});
