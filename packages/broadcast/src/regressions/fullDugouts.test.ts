import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { benchSpot, bullpenSpot } from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import type { Clip } from "@feat/broadcast/director/Director";
import { replaysFor } from "@feat/broadcast/director/replays";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { filmGame, isShown, label } from "./games.testHelper";

/**
 * Reported on December 22: "In the instant replays the dugout is empty!!" People were only there
 * for the live cameras that look into a dugout or a bullpen, and a replay comes from others.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const TEAMS = [0, 1] as const;
const PLACES = TEAMS.flatMap((team): { who: string; team: 0 | 1; at: GroundPoint }[] => [
  { who: "bench", team, at: benchSpot(team, { seat: 0, standing: false }).at },
  { who: "pen", team, at: bullpenSpot(team) },
]);

/** What the Replay button shows: the play again, from a camera picked for it. */
const byButton = (script: PlayScript): Omit<Clip, "rate" | "look"> => ({
  script,
  from: script.highlight[0],
  to: script.highlight[1],
});

/** People in a dugout or a bullpen, among them those about to run out and celebrate. */
const peopleIn = ({ actors }: PlayScript, who: string, team: 0 | 1, t: number): string[] =>
  actors
    .filter((actor) => actor.team === team && isShown(actor, t))
    .map(({ role }) => role)
    .filter((role) => role.startsWith(`${who}_`) || (who === "bench" && role.startsWith("mate_")));

describe("dugouts and bullpens in a replay", () => {
  let game: PlayScript[];
  beforeAll(() => {
    game = filmGame(11);
  });

  it("have people in them whenever the camera has them in the picture", () => {
    const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
    const empty: string[] = [];
    const looks = { bench: 0, pen: 0 };
    for (const script of game) {
      const again = replaysFor(script, { pacing: "realistic", enabled: true, deciding: false });
      const replayable = script.event.kind === "pitch" || script.event.kind === "steal";
      for (const clip of [...(again ?? []), ...(replayable ? [byButton(script)] : [])]) {
        const rig = new CameraRig(camera);
        for (let time = clip.from; time < clip.to; time += 0.4) {
          const { from, to: until, shot } = clip;
          const view = { script, time, replaying: true, elapsed: time - from, until, shot };
          rig.update(view, "auto", 0.4);
          camera.updateMatrixWorld();
          for (const { who, team, at } of PLACES) {
            const seen = new Vector3(at[0], groundHeight(...at) + 1, at[1]).project(camera);
            if (Math.abs(seen.x) > 1 || Math.abs(seen.y) > 1 || seen.z > 1) continue;
            looks[who as keyof typeof looks]++;
            if (peopleIn(script, who, team, time).length < 3)
              empty.push(label(script, `${who} of team ${team}`, time));
          }
        }
      }
    }
    expect(looks.bench).toBeGreaterThan(50);
    expect(looks.pen).toBeGreaterThan(50);
    expect(empty).toEqual([]);
  });

  it("have the same people in a play as right after it", () => {
    const moved: string[] = [];
    for (const [i, script] of game.slice(1, 150).entries()) {
      const seats = ({ actors }: PlayScript) =>
        new Map(
          actors.flatMap(({ role, playerId }) =>
            role.startsWith("bench_") && playerId ? [[playerId, role] as const] : [],
          ),
        );
      const earlier = seats(game[i]);
      for (const [id, role] of seats(script))
        if (earlier.has(id) && earlier.get(id) !== role) moved.push(label(script, role, 0));
    }
    expect(moved).toEqual([]);
  });

  it("have both base coaches on the field too", () => {
    const missing = game.filter(
      (script) =>
        (script.event.kind === "pitch" || script.event.kind === "steal") &&
        script.highlight.some(
          (t) =>
            script.actors.filter((actor) => actor.role.startsWith("coach_") && isShown(actor, t))
              .length < 2,
        ),
    );
    expect(missing.map((script) => label(script, "coaches", 0))).toEqual([]);
  });
});
