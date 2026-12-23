import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import { breakdownClip } from "@feat/broadcast/closePitch/breakdown";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, expect, it } from "vitest";

import type { Filmed } from "../zone/pitches.testHelper";
import { filmGame } from "../zone/pitches.testHelper";

const SCREENS = { upright: 0.46, tablet: 0.72, wide: 1.78, sideways: 2.16 };
/** Metres from the middle of a hitter's hips to the front of him. */
const BELLY = 0.15;

const replayed: Filmed[] = [];
beforeAll(async () => {
  for (const seed of [3, 4, 5])
    replayed.push(
      ...(await filmGame(seed, { lefties: true })).filter(({ script }) =>
        breakdownClip(script, "realistic"),
      ),
    );
}, 300_000);

it.each(Object.entries(SCREENS))("shows zone, pitch and hitter close up (%s)", (name, aspect) => {
  expect(replayed.length).toBeGreaterThan(10);
  const sides = new Set<number>();
  for (const { script, pitch } of replayed) {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const rig = new CameraRig(camera);
    rig.update({ script, time: pitch.cross, replaying: false }, "center_field", 1);
    const usual = camera.fov;
    const { from, to, shot } = breakdownClip(script, "realistic")!;
    const time = pitch.cross;
    rig.update({ script, time, elapsed: time - from, until: to, replaying: true, shot }, "auto", 1);
    camera.updateMatrixWorld();
    expect(camera.fov).toBeLessThan(usual * 0.65);

    const { left, right, top, bottom, z } = pitch.zone;
    const batter = script.actors.find(({ role }) => role === "batter")!;
    const { root, scale, pose } = sampleActor(batter, from);
    const hips = toWorld(root, scale, pose.pelvis);
    sides.add(Math.sign(root.at[0]));
    const wanted = {
      zone: new Vector3(left, bottom, z),
      "zone's far corner": new Vector3(right, top, z),
      ball: new Vector3(...pitch.at(pitch.cross)),
      hitter: new Vector3(hips[0] - Math.sign(hips[0]) * BELLY, hips[1], hips[2]),
    };
    for (const [what, at] of Object.entries(wanted)) {
      const { x, y } = at.project(camera);
      expect(Math.max(Math.abs(x), Math.abs(y)), `${what} on ${name}`).toBeLessThan(0.98);
      // The station's logo and the score box have the top corners.
      if (what !== "hitter") expect(y).toBeLessThan(0.6);
    }
  }
  expect(sides.size).toBe(2);
});
