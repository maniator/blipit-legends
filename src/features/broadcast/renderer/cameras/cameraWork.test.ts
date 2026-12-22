import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { sampleBall } from "@blipit/scene3d/timeline/sampling";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { PerspectiveCamera, Vector3 } from "three";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "../../timeline/buildScript";
import type { Stage } from "../../timeline/stage";
import { stageAfter } from "../../timeline/stage";

vi.setConfig({ testTimeout: 300_000 });

const DT = 1 / 30;
/** Picture heights a second. Faster than this feels hurried rather than hand-operated. */
const HURRIED = 2.6;
/** Change of that speed within one frame: a move that starts or stops dead. */
const ABRUPT = 0.9;

it.each([
  ["upright", 0.46],
  ["wide", 1.78],
])("pans like a person, without whipping round or losing a low ball (%s)", (_, aspect) => {
  let stage: Stage | null = null;
  const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
  const rig = new CameraRig(camera);
  const problems: string[] = [];
  for (const event of playGame(42).events.slice(0, 60) as PlayEvent[]) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    script.shots.forEach((shot, i) => {
      const end = Math.min(script.shots[i + 1]?.t ?? Infinity, script.duration);
      let facing: Vector3 | null = null;
      let speed: number | null = null;
      for (let time = shot.t; time < end; time += DT) {
        const label = `${shot.kind} ${event.seq} at ${time.toFixed(1)}`;
        rig.update({ script, time, replaying: false }, "auto", DT);
        camera.updateMatrixWorld();
        const now = camera.getWorldDirection(new Vector3());
        if (facing) {
          const slide = (now.angleTo(facing) * 180) / Math.PI / camera.fov / DT;
          if (slide > HURRIED) problems.push(`${label}: hurried ${slide.toFixed(1)}`);
          if (speed !== null && Math.abs(slide - speed) > ABRUPT) problems.push(`${label}: abrupt`);
          speed = slide;
        }
        facing = now;
        const ball = shot.subject === "ball" && time < script.revealAt && sampleBall(script, time);
        if (!ball || ball[1] > 6) continue;
        const seen = new Vector3(...ball).project(camera);
        if (Math.max(Math.abs(seen.x), Math.abs(seen.y)) > 1) problems.push(`${label}: lost`);
      }
    });
  }
  expect(problems.slice(0, 10)).toEqual([]);
});

it.each(["auto", "behind_pitcher"] as const)(
  "closes in on the fans who get a foul ball, when it stays to look (%s)",
  (chosen) => {
    let looked = 0;
    // As many games as it takes to see enough of them.
    for (let seed = 42; seed < 72 && looked <= 5; seed++) {
      let stage: Stage | null = null;
      for (const event of playGame(seed).events) {
        const script = buildPlayScript(event, { stage, pacing: "realistic" });
        stage = stageAfter(script);
        const landed = script.ball.find((s) => s.kind === "dead" && s.at[1] > 1 && Math.abs(s.at[0]) > 30); // prettier-ignore
        const cut = landed && script.shots.find((shot) => shot.t > landed.t0);
        if (event.kind !== "pitch" || event.result || !landed || !cut || cut.t < landed.t0 + 2)
          continue;
        looked++;
        const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
        const rig = new CameraRig(camera);
        for (let time = landed.t0 - 2; time < cut.t - 0.5; time += DT)
          rig.update({ script, time, replaying: false }, chosen, DT);
        camera.updateMatrixWorld();
        const at = new Vector3(...(landed.kind === "dead" ? landed.at : [0, 0, 0]));
        const metres = camera.position.distanceTo(at);
        expect(2 * metres * Math.tan((camera.fov * Math.PI) / 360)).toBeLessThan(7);
        const seen = at.project(camera);
        expect(Math.hypot(seen.x, seen.y)).toBeLessThan(0.3);
      }
    }
    expect(looked).toBeGreaterThan(5);
  },
);
