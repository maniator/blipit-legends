import type { PlayEvent } from "@feat/gameplay/context/index";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { sampleRoot } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";
import type { PlayScript } from "./types";

vi.setConfig({ testTimeout: 60_000 });

const PACINGS = ["realistic", "brisk", "fast"] as const;

const scriptsOf = (events: PlayEvent[], pacing: (typeof PACINGS)[number]): PlayScript[] => {
  let stage: Stage | null = null;
  return events.map((event) => {
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    return script;
  });
};

/** Degrees between where someone faces and where the ball goes. */
const turned = (yaw: number, dx: number, dz: number): number => {
  const off = Math.atan2(dx, dz) - yaw;
  return Math.abs((Math.atan2(Math.sin(off), Math.cos(off)) * 180) / Math.PI);
};

it.each(PACINGS)("faces every pitch and throw the way the ball goes, %s", (pacing) => {
  const problems: string[] = [];
  for (const seed of [11, 42, 777]) {
    for (const script of scriptsOf(playGame(seed).events, pacing)) {
      script.ball.forEach((seg, i) => {
        const before = script.ball[i - 1];
        if (seg.kind !== "flight" || before?.kind !== "held") return;
        const track = script.actors.find((a) => a.role === before.by);
        if (!track) return;
        const [dx, dz] = [seg.to[0] - seg.from[0], seg.to[2] - seg.from[2]];
        const { yaw } = sampleRoot(track, seg.t0);
        const motion = track.segments.filter((s) => s.t0 <= seg.t0).pop()?.motion;
        const degrees = turned(yaw, dx, dz);
        // On a pivot the feet stay with the bag while the shoulders come around.
        const limit = motion === "field_pivot" ? 145 : 25;
        if (degrees > limit)
          problems.push(
            `${seed}#${script.event.seq} ${before.by} ${motion} ${degrees.toFixed(0)}° at ${seg.t0.toFixed(1)}`,
          );
      });
    }
  }
  expect(problems.slice(0, 15)).toEqual([]);
});
