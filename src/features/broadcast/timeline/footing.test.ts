import { groundHeight } from "@blipit/scene3d/field/ground";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const DEG = Math.PI / 180;
const FRAME = 1 / 30;
/** A sole this close to the ground carries weight. */
const PLANTED = 0.004;
/** With the heel up this far, a foot may pivot on its ball. */
const HEEL_UP = 12 * DEG;
const MOST_PER_FRAME = 4 * DEG;
/** Runners take a bend at speed on feet that turn with them a little. */
const ON_A_BEND = 6 * DEG;
const RUNNING = new Set(["jog", "run"]);

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Hitters turn on the balls of both feet as they swing and come back; the clips are judged alone. */
const SWINGS = new Set(["bat_swing", "bat_recover", "bat_loosen"]);

/** Moments at which someone rotates on a foot that is flat on the ground. */
const spinsOf = (track: ActorTrack, until: number): string[] => {
  const spins: string[] = [];
  const planted: Record<"l" | "r", number | null> = { l: null, r: null };
  for (let t = track.visible[0]; t < Math.min(until, track.visible[1]); t += FRAME) {
    const { pose, root, scale } = sampleActor(track, t);
    for (const side of ["l", "r"] as const) {
      const [yaw, pitch] = side === "l" ? pose.footRotL : pose.footRotR;
      const [x, y, z] = toWorld(root, scale, solePoint(pose, side));
      const flat = y - groundHeight(x, z) < PLANTED && pitch < HEEL_UP;
      const facing = yaw + root.yaw;
      const was = planted[side];
      planted[side] = flat ? facing : null;
      if (!flat || was === null) continue;
      const degrees = Math.abs(wrap(facing - was));
      const motion = track.segments.filter((s) => s.t0 <= t).pop()?.motion;
      const most = RUNNING.has(motion ?? "") ? ON_A_BEND : MOST_PER_FRAME;
      if (degrees > most && !SWINGS.has(motion ?? ""))
        spins.push(`${track.role} ${motion} ${side} ${(degrees / DEG).toFixed(0)}° at ${t.toFixed(2)}`); // prettier-ignore
    }
  }
  return spins;
};

it.each(["realistic", "brisk", "fast"] as const)(
  "nobody turns on a planted foot in a game, %s",
  async (pacing) => {
    let stage: Stage | null = null;
    const spins: string[] = [];
    for (const event of playGame(42).events.slice(0, 24) as PlayEvent[]) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing });
      stage = stageAfter(script);
      for (const track of script.actors)
        spins.push(...spinsOf(track, script.duration).map((spin) => `#${event.seq} ${spin}`));
    }
    // At Fast someone may have to turn right round in no time, and slips for a single frame.
    const allowed = pacing === "fast" ? 2 : 0;
    expect(spins.length, spins.slice(0, 15).join("\n")).toBeLessThanOrEqual(allowed);
  },
  300_000,
);
