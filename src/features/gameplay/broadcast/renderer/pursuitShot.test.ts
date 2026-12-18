import { Vector3 } from "three";
import { expect, it } from "vitest";

import { sampleBroadcastPlay, type Vec3 } from "../model";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { CameraRig } from "./cameraRig";

it.each(["flyout", "triple"] as const)("frames the ball and pursuing defender on a %s", (kind) => {
  const initial = event(game, game, { kind, contact: "deep" });
  for (const [w, h] of [
    [1440, 847],
    [360, 560],
  ]) {
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(w, h);
    const edge = (point: Vec3) => {
      const { x, y } = new Vector3(...point).project(rig.camera);
      return Math.max(Math.abs(x), Math.abs(y));
    };
    try {
      for (const pitchKey of [1, 9, 15, 29, 44]) {
        const play = { ...initial, after: { ...initial.after, pitchKey } };
        const last = kind === "flyout" ? 0.73 : 0.865;
        for (let i = 80; i <= last * 200; i++) {
          const frame = sampleBroadcastPlay(play, i / 200);
          const actor = frame.players.find((a) => a.defense?.role === "pursuit")!;
          rig.update({
            frame,
            kind: play.kind,
            contact: play.contact,
            delta: 33,
            reducedMotion: false,
            seeking: i === 80,
          });
          rig.camera.updateMatrixWorld();
          expect(edge(frame.ball), "ball pitch " + pitchKey + " at " + i).toBeLessThan(0.94);
          if (new Vector3(...frame.ball).distanceTo(new Vector3(...actor.position)) > 14) continue;
          expect(edge(actor.position), "feet pitch " + pitchKey + " at " + i).toBeLessThan(0.95);
          const [x, y, z] = actor.position;
          expect(edge([x, y + 2.25, z]), "reach pitch " + pitchKey + " at " + i).toBeLessThan(0.95);
        }
      }
    } finally {
      rig.dispose();
    }
  }
});
