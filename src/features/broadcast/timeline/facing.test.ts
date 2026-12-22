import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

vi.setConfig({ testTimeout: 300_000 });

const PACINGS = ["realistic", "brisk", "fast"] as const;

const scriptsOf = async (
  events: PlayEvent[],
  pacing: (typeof PACINGS)[number],
): Promise<PlayScript[]> => {
  let stage: Stage | null = null;
  const scripts: PlayScript[] = [];
  for (const event of events) {
    await takeTurn();
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    scripts.push(script);
  }
  return scripts;
};

/** Degrees between where someone faces and where the ball goes. */
const turned = (yaw: number, dx: number, dz: number): number => {
  const off = Math.atan2(dx, dz) - yaw;
  return Math.abs((Math.atan2(Math.sin(off), Math.cos(off)) * 180) / Math.PI);
};

it.each(PACINGS)("faces every pitch and throw the way the ball goes, %s", async (pacing) => {
  const problems: string[] = [];
  for (const seed of [11, 42, 777]) {
    for (const script of await scriptsOf(playGame(seed).events, pacing)) {
      script.ball.forEach((seg, i) => {
        const before = script.ball[i - 1];
        if (seg.kind !== "flight" || before?.kind !== "held") return;
        const track = script.actors.find((a) => a.role === before.by);
        if (!track) return;
        const [dx, dz] = [seg.to[0] - seg.from[0], seg.to[2] - seg.from[2]];
        const { yaw } = sampleRoot(track, seg.t0);
        const motion = track.segments.filter((s) => s.t0 <= seg.t0).pop()?.motion;
        const degrees = turned(yaw, dx, dz);
        // On a pivot the feet stay with the bag while the shoulders come around. The turn is as
        // wide as the angle between the feed and first base: most from a shortstop playing deep.
        const limit = motion === "field_pivot" ? 155 : 25;
        if (degrees > limit)
          problems.push(
            `${seed}#${script.event.seq} ${before.by} ${motion} ${degrees.toFixed(0)}° at ${seg.t0.toFixed(1)}`,
          );
      });
    }
  }
  expect(problems.slice(0, 15)).toEqual([]);
});
