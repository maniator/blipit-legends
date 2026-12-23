import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, ActorTrack } from "@blipit/scene3d/timeline/types";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Bag } from "@feat/broadcast/timeline/fielding";
import { bagSpot } from "@feat/broadcast/timeline/fielding";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PlayEvent, RunnerMove } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { startNewEngineGame } from "@test/helpers/newEngine";
import { takeTurn } from "@test/helpers/takeTurn";

import { distance } from "./games.testHelper";

/*
 * Only first base can be overrun, by a hitter who goes straight through it. Anybody else who is off
 * the bag while a fielder there has the ball would be tagged out, so nobody may stand like that.
 */

/** Metres from a bag within which a fielder with the ball covers it. */
const COVERS = 4;
/** Metres from its middle that still are a foot on it. */
const ON_IT = 1;

interface Seen {
  where: string;
  /** Farthest that the runner was from the bag while somebody there had the ball. */
  off: number;
  /** Hardest that they brake on foot around getting there, metres a second squared. */
  brakes: number;
}

const reaches = (track: ActorTrack, bag: GroundPoint, until: number): number | null => {
  for (let t = 0; t < until; t += 0.04)
    if (distance(sampleRoot(track, t).at, bag) < ON_IT) return t;
  return null;
};

const hardest = (track: ActorTrack, there: number, until: number): number => {
  if (track.segments.some(({ motion, t0 }) => motion.startsWith("slide_") && t0 < there + 1))
    return 0;
  const speed = (t: number): number => sampleRoot(track, t).speed;
  let most = 0;
  for (let t = there - 1; t < Math.min(there + 2.5, until - 0.2); t += 0.04)
    most = Math.max(most, (speed(t) - speed(t + 0.2)) / 0.2);
  return most;
};

const watch = (script: PlayScript): Seen[] => {
  const { event, ball, actors, duration } = script;
  if (event.kind !== "pitch") return [];
  const spotOf = (role: string, t: number): GroundPoint =>
    sampleRoot(actors.find((actor) => actor.role === role)!, t).at;
  const safe = ({ from, to }: RunnerMove): Seen[] => {
    if (to === "out" || to === "home" || to === from) return [];
    const role: ActorRole = from === "batter" ? "batter" : (`runner_${from + 1}` as ActorRole);
    const bag = bagSpot(to as Bag);
    const track = actors.find((actor) => actor.role === role)!;
    const there = reaches(track, bag, duration);
    if (there === null) return [];
    // Straight through first is allowed.
    if (to === 0 && from === "batter") return [];
    let off: number | null = null;
    for (const span of ball) {
      if (span.kind !== "held") continue;
      for (let t = Math.max(there, span.t0); t < Math.min(span.t1, duration); t += 0.1)
        if (distance(spotOf(span.by, t), bag) < COVERS)
          off = Math.max(off ?? 0, distance(sampleRoot(track, t).at, bag));
    }
    if (off === null) return [];
    return [
      {
        where: `#${event.seq} ${event.result} ${role}`,
        off,
        brakes: hardest(track, there, duration),
      },
    ];
  };
  return event.moves.flatMap(safe);
};

const throughNewEngine = (seed: number): PlayEvent[] => {
  const game = startNewEngineGame(seed);
  const all = new Map<number, PlayEvent>();
  game.playOut(() => game.events().forEach((event) => all.set(event.seq, event)));
  return [...all.values()].sort((a, b) => a.seq - b.seq);
};

describe.each([
  ["today's engine", (seed: number) => playGame(seed).events, [1, 2, 3, 4, 20, 22]],
  ["the new engine", throughNewEngine, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]],
] as const)("with plays of %s", (_, play, seeds) => {
  const seen: Seen[] = [];
  beforeAll(async () => {
    for (const seed of seeds) {
      let stage: Stage | null = null;
      for (const event of play(seed)) {
        await takeTurn();
        const script = buildPlayScript(event, { stage, pacing: "realistic" });
        stage = stageAfter(script);
        seen.push(...watch(script).map((one) => ({ ...one, where: `game ${seed} ${one.where}` })));
      }
    }
  }, 300_000);

  it("a runner is back on the bag before a fielder there has the ball", () => {
    expect(seen.length).toBeGreaterThan(3);
    expect(seen.filter(({ off }) => off > ON_IT)).toEqual([]);
  });

  it("nobody stops there as if against a wall", () => {
    expect(seen.filter(({ brakes }) => brakes > 11)).toEqual([]);
  });
});
