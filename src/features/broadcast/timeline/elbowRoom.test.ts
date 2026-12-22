import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

vi.setConfig({ testTimeout: 300_000 });

const FIELDER = /^(P|C|1B|2B|3B|SS|LF|CF|RF)$/;
const STEP = 0.1;
/** Metres between two people below which one is standing inside the other. */
const TOUCHING = 0.45;
/** Seconds two people may take to brush past each other. */
const PASSING = 0.35;

const present = ({ visible }: ActorTrack, t: number): boolean => t >= visible[0] && t <= visible[1];

it.each([42, 7])("keeps runners and fielders out of each other during play (game %i)", (seed) => {
  let stage: Stage | null = null;
  const crowded: string[] = [];
  for (const event of playGame(seed).events as PlayEvent[]) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"));
    const live = event.kind === "steal" ? script.revealAt - 4 : contact?.t;
    if (live === undefined || script.revealAt <= live) continue;
    const runners = script.actors.filter(({ role }) => /^(batter|runner_)/.test(role));
    const fielders = script.actors.filter(({ role }) => FIELDER.test(role));
    for (const runner of runners)
      for (const fielder of fielders) {
        let together = 0;
        for (let t = live; t < script.revealAt + 1; t += STEP) {
          if (!present(runner, t) || !present(fielder, t)) continue;
          const [a, b] = [sampleRoot(runner, t).at, sampleRoot(fielder, t).at];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < TOUCHING) together += STEP;
        }
        if (together > PASSING)
          crowded.push(
            `${event.seq} ${runner.role} in ${fielder.role} for ${together.toFixed(1)} s`,
          );
      }
  }
  expect(crowded).toEqual([]);
});
