import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildLoosening } from "./loosenUp";
import { sampleActor, sampleBall } from "./sampling";
import { stageAfter } from "./stage";
import type { PlayScript } from "./types";

/** The start of a game, as the player hands it over. */
const opening = (seed: number): PlayEvent => {
  const { seq, before, inning, battingTeam } = playGame(seed).events[0];
  return { kind: "session", seq, before, after: before, inning, battingTeam };
};
const build = (seed: number, seconds = 23): PlayScript =>
  buildLoosening(opening(seed), { seconds });

describe("the teams loosening up before a game", () => {
  it("has both teams out there, each player once, throwing, stretching and running", () => {
    for (const seed of [42, 7, 3]) {
      const { actors, spareBalls } = build(seed);
      for (const team of [0, 1]) {
        const side = actors.filter((actor) => actor.team === team);
        expect(side.length).toBeGreaterThanOrEqual(7);
        const did = new Set(side.flatMap(({ segments }) => segments.map(({ motion }) => motion)));
        for (const motion of ["warmup_throw", "field_catch_chest", "idle_stretch", "run"] as const)
          expect([...did]).toContain(motion);
      }
      const ids = actors.map(({ team, playerId }) => `${team}:${playerId}`);
      expect(new Set(ids).size).toBe(ids.length);
      expect(spareBalls.length).toBe(4);
    }
  });

  it("is the same every time for one game", () => {
    expect(build(42)).toEqual(build(42));
  });

  it("ends with the visitors on the way in and the home side still out there", () => {
    for (const seconds of [23, 11]) {
      const { players } = stageAfter(build(42, seconds));
      expect(players.filter(({ team }) => team === 1).length).toBe(7);
      const first = build(42, seconds).actors.find(({ role }) => role === "mate_0")!;
      const metres = (t: number) => Math.hypot(...sampleActor(first, t).root.at);
      expect(metres(seconds)).toBeLessThan(metres(0) - 3);
    }
  });

  it("keeps everyone apart and at a pace people can run", () => {
    const wrong: string[] = [];
    for (const [seed, seconds] of [
      [42, 23],
      [7, 11],
      [3, 8],
    ])
      for (let { actors } = build(seed, seconds), t = 0; t < seconds; t += 0.1) {
        const there = actors.filter(({ visible }) => t >= visible[0] && t < visible[1]);
        const spots = there.map((track) => sampleActor(track, t).root);
        spots.forEach((a, i) => {
          if (a.speed > 8) wrong.push(`${there[i].role} runs ${a.speed.toFixed(1)} m/s`);
          spots.slice(i + 1).forEach((b, k) => {
            const metres = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
            if (metres < 0.6)
              wrong.push(`${seed}: ${there[i].role} ${there[i + 1 + k].role} ${t.toFixed(1)}`);
          });
        });
      }
    expect(wrong).toEqual([]);
  });

  it("never lets a ball jump or stay behind", () => {
    const script = build(42);
    for (const segments of script.spareBalls) {
      const ball = { ...script, ball: segments };
      let last = sampleBall(ball, 0);
      for (let t = 0.02; t < script.duration; t += 0.02) {
        const now = sampleBall(ball, t);
        if (now && last)
          expect(Math.hypot(...now.map((v, i) => v - last![i])), t.toFixed(2)).toBeLessThan(0.8);
        last = now;
      }
      expect(segments[segments.length - 1].kind).toBe("held");
    }
  });
});
