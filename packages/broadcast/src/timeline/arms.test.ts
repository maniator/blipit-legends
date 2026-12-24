import { armOutside } from "@blipit/scene3d/motion/testProbe";
import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import { battingSide } from "./cast";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

type Pacing = "realistic" | "brisk" | "fast";

/** A forearm may press on the chest, which gives; nearer the spine than this it is inside. */
const INSIDE = 0.68;
const FRAME = 1 / 30;

const armsInside = (track: ActorTrack, until: number, frame = FRAME): string[] => {
  const inside: string[] = [];
  for (let t = track.visible[0]; t < Math.min(until, track.visible[1]); t += frame) {
    const { pose } = sampleActor(track, t);
    for (const side of ["l", "r"] as const) {
      const near = armOutside(pose, side);
      if (near >= INSIDE) continue;
      const { motion } = track.segments.filter((s) => s.t0 <= t).pop()!;
      inside.push(`${track.role} ${motion} ${side} ${near.toFixed(2)} at ${t.toFixed(2)}`);
    }
  }
  return inside;
};

/** Films events one after another, each from where the last one left everybody. */
const film = async (
  events: readonly PlayEvent[],
  pacing: Pacing,
  look: (script: PlayScript, event: PlayEvent) => void,
): Promise<void> => {
  let stage: Stage | null = null;
  for (const event of events) {
    await takeTurn();
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    look(script, event);
  }
};

/** Pinch hitters of a few games, each with the play before and the first pitches after. */
const pinchHitters = [2, 3, 5].flatMap((seed) => {
  const { events } = playGame(seed);
  return events.flatMap((event, i) =>
    event.kind === "pinch_hitter"
      ? [
          {
            side: battingSide(event.after, event.inId),
            id: event.inId,
            around: events.slice(Math.max(0, i - 1), i + 4),
          },
        ]
      : [],
  );
});

describe("a pinch hitter", () => {
  it("comes in batting left and right in these games", () => {
    expect(new Set(pinchHitters.map(({ side }) => side))).toEqual(new Set(["L", "R"]));
  });

  it.each(["realistic", "brisk", "fast"] as const)(
    "strolls out on their own side of the bat, arms clear of the body, %s",
    async (pacing) => {
      for (const { side, id, around } of pinchHitters) {
        await film(around, pacing, (script, event) => {
          const hitter = script.actors.find((actor) => actor.playerId === id);
          if (!hitter) return;
          expect(armsInside(hitter, script.duration)).toEqual([]);
          // Another pinch hitter may be sent up for them right after.
          if (event.kind !== "pinch_hitter" || event.inId !== id) return;
          expect(hitter.segments.every(({ params }) => params.side === side)).toBe(true);
          for (let t = 0; t < script.duration; t += 0.1)
            expect(sampleRoot(hitter, t).speed).toBeLessThan(2.4);
        });
      }
    },
    60_000,
  );
});

/** A quarter of a game: both halves of an inning, new hitters, pitching changes and the late game. */
const quarter = playGame(42).events.filter((_, i) => i % 12 < 3);
const THIRDS = ["first", "second", "last"] as const;

// In three parts, because looking at every arm of everybody takes minutes on a slow machine.
it.each(THIRDS)(
  "nobody's arms go through their body, whatever they come from or go to, %s third",
  async (third) => {
    const inside: string[] = [];
    const size = Math.ceil(quarter.length / THIRDS.length);
    const from = THIRDS.indexOf(third) * size;
    await film(quarter.slice(from, from + size), "realistic", (script, event) => {
      for (const track of script.actors)
        inside.push(
          ...armsInside(track, script.duration, 2 * FRAME).map((arm) => `#${event.seq} ${arm}`),
        );
    });
    expect(inside).toEqual([]);
  },
  300_000,
);
