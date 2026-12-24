import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, UMPIRE_SPOTS } from "@blipit/scene3d/field/geometry";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack, Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { expect, it, vi } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

vi.setConfig({ testTimeout: 300_000 });

const HOME: GroundPoint = [0, 0];
const SHOWN = ["realistic", "brisk", "fast"] as const satisfies readonly Pacing[];

const film = async (
  events: ReturnType<typeof playGame>["events"],
  pacing: (typeof SHOWN)[number],
  look: (script: PlayScript, event: ReturnType<typeof playGame>["events"][number]) => void,
): Promise<void> => {
  let stage: Stage | null = null;
  for (const event of events) {
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    look(script, event);
  }
  await takeTurn();
};

const trackOf = ({ actors }: PlayScript, role: string): ActorTrack =>
  actors.find((actor) => actor.role === role)!;

/** Where the body is, not only the point it is hung from: a slide moves one without the other. */
const hipsAt = (track: ActorTrack, t: number): GroundPoint => {
  const { root, scale, pose } = sampleActor(track, t);
  const [x, , z] = toWorld(root, scale, pose.pelvis);
  return [x, z];
};

/** The owner, on a home run: "why does the player stop short at home and then turn around?" */
it.each(SHOWN)("nobody who scores stops on the plate or runs through the umpire, %s", async (p) => {
  const seen = { home: 0, away: 0 };
  for (const seed of [9, 10, 11])
    await film(playGame(seed).events, p, (script, event) => {
      if (event.kind !== "pitch") return;
      for (const { from, to } of event.moves) {
        if (to !== "home" || from === "batter") continue;
        const track = trackOf(script, `runner_${from + 1}`);
        if (track.segments.some(({ motion }) => motion.startsWith("slide_"))) continue;
        const name = `seed ${seed} #${event.seq} runner_${from + 1}`;
        const walked = event.result === "walk";
        let t = 0;
        while (t < script.duration && distance(sampleRoot(track, t).at, HOME) > 0.4) t += 0.02;
        // A fast broadcast moves on while the last of them is still on his way.
        if (p === "fast" && t >= script.duration) continue;
        expect(t, name).toBeLessThan(script.duration);
        for (let near = t - 0.5; near < t + 0.8; near += 0.05)
          expect(sampleRoot(track, near).speed, name).toBeGreaterThan(walked ? 0.5 : 1);
        if (event.result !== "homerun")
          for (let after = t; after < Math.min(script.duration, track.visible[1]); after += 0.05)
            expect(
              distance(sampleRoot(track, after).at, UMPIRE_SPOTS.plate),
              `${name} ${(after - t).toFixed(1)}`,
            ).toBeGreaterThan(0.6);
        seen[event.battingTeam === 1 ? "home" : "away"] += 1;
      }
    });
  expect(Math.min(seen.home, seen.away)).toBeGreaterThan(2);
});

it("whoever scores the winning run is the hero of the picture, and never jumps back", async () => {
  // Bottom of the ninth, a run behind: it takes two, and the first of them wins nothing.
  const behind = {
    ...makeMatchupState(),
    inning: 9,
    atBat: 1 as const,
    score: [4, 3] as [number, number],
    inningRuns: [[4], [3]] as [number[], number[]],
    baseLayout: [1, 1, 1] as [0 | 1, 0 | 1, 0 | 1],
  };
  const seen = { hits: 0, slides: 0, second: 0, outs: 0 };
  for (let seed = 1; seed <= 40; seed += 1)
    await film(playGame(seed, behind).events.slice(-3), "realistic", (script, event) => {
      if (event.kind !== "pitch" || !event.endsGame || event.result === "homerun") return;
      const scorers = event.moves.filter(({ to }) => to === "home").length;
      if (!scorers || event.after.score[1] <= event.after.score[0]) return;
      const shot = [...script.shots].reverse().find(({ t }) => t <= script.revealAt)!;
      if (event.result === "walk") return;
      seen.hits += 1;
      if (event.outs) seen.outs += 1;
      const name = `seed ${seed} #${event.seq}`;
      expect(shot, name).toMatchObject({ kind: "runner" });
      const track = trackOf(script, shot.subject!);
      // On an out the call comes last, so by then he may have run on.
      expect(distance(hipsAt(track, script.revealAt), HOME), name).toBeLessThan(
        event.outs ? 7 : 1.3,
      );
      if (scorers > 1) seen.second += 1;
      if (track.segments.some(({ motion }) => motion.startsWith("slide_"))) seen.slides += 1;
      let last = hipsAt(track, script.revealAt - 1);
      for (let t = script.revealAt - 1; t < script.revealAt + 6; t += 1 / 30) {
        const next = hipsAt(track, t);
        expect(
          distance(last, next) * 30,
          `${name} ${(t - script.revealAt).toFixed(2)}`,
        ).toBeLessThan(9.5);
        last = next;
      }
    });
  expect(seen.hits).toBeGreaterThan(8);
  expect(seen.second).toBeGreaterThan(2);
  expect(seen.outs).toBeGreaterThan(0);
  expect(seen.slides).toBeGreaterThan(1);
});
