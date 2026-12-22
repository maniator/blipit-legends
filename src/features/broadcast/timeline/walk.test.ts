import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PitchEvent, PlayEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it, vi } from "vitest";

import { playGame, playUntil } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

// These replay complete games, which takes longer than five seconds on a busy machine.
vi.setConfig({ testTimeout: 300_000 });

const isWalk = (e: PlayEvent): e is PitchEvent =>
  e.kind === "pitch" && e.result === "walk" && !e.endsGame;
const walks = playUntil(1, { wanted: isWalk, count: 6 }).flat().filter(isWalk);

describe("a walk", () => {
  it.each(["realistic", "brisk"] as const)("ends with the hitter at first, %s", (pacing) => {
    expect(walks.length).toBeGreaterThan(5);
    for (const event of walks) {
      const script = buildPlayScript(event, { stage: null, pacing });
      const batter = script.actors.find((actor) => actor.role === "batter")!;
      const end = sampleRoot(batter, script.duration);
      expect(Math.hypot(end.at[0] - 19.4, end.at[1] + 19.4)).toBeLessThan(3);
      const late = script.shots.filter((shot) => shot.t > script.revealAt - 1);
      expect(late.some((shot) => shot.kind === "runner" && shot.subject === "batter")).toBe(true);
    }
  });
});

describe("the next hitter", () => {
  const events = playGame(42).events;

  it.each(["realistic", "brisk", "fast"] as const)(
    "walks to the plate, %s",
    (pacing) => {
      let stage: Stage | null = null;
      let arrivals = 0;
      let fielding: number | null | undefined;
      const breaks: { seconds: number; swings: boolean }[] = [];
      for (const event of events) {
        const script = buildPlayScript(event, { stage, pacing });
        stage = stageAfter(script);
        const batter = script.actors.find((actor) => actor.role === "batter");
        const team = script.actors.find((actor) => actor.role === "P")?.team;
        const changed = fielding !== undefined && team !== fielding;
        fielding = team;
        const digIn = batter?.segments.find((s) => s.motion === "bat_stance")?.t0 ?? 0;
        const walk = batter?.segments.find((s) => s.motion === "bat_walk" && s.t0 < digIn);
        if (!batter || !walk) continue;
        arrivals += 1;
        const swings = batter.segments.some((s) => s.motion === "bat_loosen" && s.t0 < digIn);
        if (changed) breaks.push({ seconds: digIn, swings });
        else if (pacing === "realistic") expect(swings).toBe(true);
        let last = sampleRoot(batter, walk.t0);
        for (let t = walk.t0; t < digIn; t += 0.1) {
          const now = sampleRoot(batter, t);
          const close = Math.hypot(now.at[0], now.at[1]) < 5;
          // Faster than this is a jog.
          if (close) expect(now.speed).toBeLessThan(2.3);
          last = now;
        }
        expect(Math.hypot(last.at[0], last.at[1])).toBeLessThan(2.2);
        // Comes in from behind the box, so there is little left to turn.
        const plate = last.at[0] < 0 ? Math.PI / 2 : -Math.PI / 2;
        const left = sampleRoot(batter, walk.t1).yaw - plate;
        expect(Math.abs(Math.atan2(Math.sin(left), Math.cos(left)))).toBeLessThan(0.6);
      }
      expect(arrivals).toBeGreaterThan(40);
      if (pacing !== "realistic") return;
      // Between innings a practice swing is shown when it fits, and never makes anyone wait for it.
      expect(breaks.some(({ swings }) => swings)).toBe(true);
      expect(breaks.some(({ swings }) => !swings)).toBe(true);
      const mean = breaks.reduce((sum, { seconds }) => sum + seconds, 0) / breaks.length;
      expect(mean).toBeLessThan(27.5);
      // A whole game takes a while on a busy build machine.
    },
    60_000,
  );
});
