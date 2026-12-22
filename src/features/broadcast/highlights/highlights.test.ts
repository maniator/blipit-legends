import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { Highlight } from "./bestPlays";
import { pickHighlights, rememberPlays } from "./bestPlays";
import { buildReel } from "./buildReel";
import { describeHighlight, scorebugThen } from "./describe";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const SEEDS = [1, 7, 42, 99, 123, 2024, 31337, 5, 6, 8];
let games: PlayEvent[][];
/** Fed one play at a time, the way a game arrives. */
const remembered = (events: PlayEvent[]) =>
  events.reduce<readonly Highlight[]>((known, event) => rememberPlays(known, [event]), []);
beforeAll(() => {
  games = SEEDS.map((seed) => playGame(seed).events);
});

const leadOf = (score: readonly number[], team: 0 | 1) => score[team] - score[1 - team];

describe("choosing highlights", () => {
  it("offers five to eight plays of every game, in order, ending with the last out or hit", () => {
    for (const events of games) {
      const picked = pickHighlights(remembered(events));
      expect(picked.length).toBeGreaterThanOrEqual(5);
      expect(picked.length).toBeLessThanOrEqual(8);
      expect(picked.map(({ seq }) => seq)).toEqual(
        picked.map(({ seq }) => seq).sort((a, b) => a - b),
      );
      expect(picked[picked.length - 1].endsGame).toBe(true);
      expect(new Set(picked).size).toBe(picked.length);
    }
  });

  it("always has the play that put the winner ahead for good", () => {
    for (const events of games) {
      const { score } = events[events.length - 1].after;
      const winner = score[0] > score[1] ? 0 : 1;
      const decisive = events.findLast(
        ({ before, after }) => leadOf(before.score, winner) <= 0 && leadOf(after.score, winner) > 0,
      );
      expect(pickHighlights(remembered(events))).toContain(decisive);
    }
  });

  it("does not fill up with strikeouts", () => {
    for (const events of games) {
      const strikeouts = pickHighlights(remembered(events)).filter(
        (play) => play.kind === "pitch" && play.result === "strikeout" && !play.endsGame,
      );
      expect(strikeouts.length).toBeLessThanOrEqual(2);
    }
  });

  it("leaves out errors, walks and grounders that brought nobody home", () => {
    const plain = ["reached_on_error", "walk", "ground_out", "fielders_choice"];
    for (const play of games.flatMap((events) => pickHighlights(remembered(events))))
      if (play.kind === "pitch" && !play.endsGame && plain.includes(play.result ?? ""))
        expect(play.runs).toBeGreaterThan(0);
  });

  it("starts over with a new or restored game and never keeps too many", () => {
    const known = remembered(games[0]);
    expect(known.length).toBeLessThanOrEqual(40);
    const { before, after, inning, battingTeam } = games[1][0];
    const session: PlayEvent = { kind: "session", seq: 900, before, after, inning, battingTeam };
    expect(rememberPlays(known, [session])).toEqual([]);
    expect(rememberPlays(known, [games[0][0], session, ...games[1]])).toEqual(
      rememberPlays([], games[1]),
    );
    expect(pickHighlights([])).toEqual([]);
  });
});

describe("the reel", () => {
  it("shows each play from before the pitch until after its outcome, in under two minutes", () => {
    for (const events of games) {
      const reel = buildReel(remembered(events));
      for (const { script, from, to, rate } of reel) {
        expect(from).toBeLessThan(script.highlight[0] + 0.001);
        expect(to).toBeGreaterThan(script.revealAt);
        expect(to).toBeLessThanOrEqual(script.duration);
        expect(rate).toBe(1);
        // No other picture flashes by before the pitch.
        expect(script.shots.filter(({ t }) => t > from && t <= script.highlight[0])).toEqual([]);
      }
      const seconds = reel.reduce((sum, { from, to }) => sum + to - from, 0);
      expect(seconds).toBeGreaterThan(25);
      expect(seconds).toBeLessThan(120);
    }
  });

  it("keeps the score of the moment, before and after the outcome", () => {
    for (const play of games.flatMap((events) => pickHighlights(remembered(events)))) {
      expect(scorebugThen(play, false)).toMatchObject({
        score: play.before.score,
        inning: play.inning,
        half: play.battingTeam,
      });
      expect(scorebugThen(play, true).score).toEqual(play.after.score);
    }
  });

  it("names every play, and only a home win on the last swing is a walk-off", () => {
    for (const play of games.flatMap((events) => pickHighlights(remembered(events)))) {
      const { inning, title, detail } = describeHighlight(play);
      expect(inning).toMatch(/^(Top|Bottom) of the \d+(st|nd|rd|th)$/);
      expect(`${title} ${detail}`).not.toMatch(/undefined|null/);
      const walkOff = play.endsGame && play.battingTeam === 1 && play.runs > 0;
      expect(title.startsWith("Walk-off")).toBe(walkOff);
    }
  });
});
