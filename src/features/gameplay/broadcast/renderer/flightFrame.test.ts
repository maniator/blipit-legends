import { Vector3 } from "three";
import { expect, it } from "vitest";

import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { chooseShot } from "./cameraDirector";
import { CameraRig } from "./cameraRig";

it.each(["home-run", "flyout"] as const)(
  "frames the chase through the apex of a deep %s",
  (kind) => {
    const base = event(game, game, { kind, contact: "deep" });
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    try {
      for (const replaying of [false, true])
        for (const [w, h] of [
          [1440, 847],
          [360, 560],
        ]) {
          rig.resize(w, h);
          for (const pitchKey of [1, 6, 15, 29, 37, 51, 74]) {
            const play = { ...base, after: { ...base.after, pitchKey } };
            for (let i = 80; i <= 134; i++) {
              const frame = sampleBroadcastPlay(play, i / 200);
              rig.update({
                frame,
                kind,
                delta: 33,
                reducedMotion: false,
                replaying,
                seeking: i === 80,
              });
              rig.camera.updateMatrixWorld();
              const ball = new Vector3(...frame.ball).project(rig.camera);
              expect(
                Math.max(Math.abs(ball.x), Math.abs(ball.y)),
                [pitchKey, i, replaying, w].join(" "),
              ).toBeLessThan(0.96);
              if (i < 101) continue;
              const runner = frame.players.find((a) => a.defense?.role === "pursuit")!;
              const feet = new Vector3(...runner.position).project(rig.camera);
              expect(
                Math.max(Math.abs(feet.x), Math.abs(feet.y)),
                [pitchKey, i, replaying, w].join(" "),
              ).toBeLessThan(0.96);
            }
          }
        }
    } finally {
      rig.dispose();
    }
  },
);

it("keeps the wall in frame through an unsuccessful leap and follows the runner afterward", () => {
  const base = event(game, game, { kind: "home-run", contact: "deep" });
  const play = Array.from({ length: 100 }, (_, pitchKey) => ({
    ...base,
    after: { ...base.after, pitchKey },
  })).find((candidate) =>
    sampleBroadcastPlay(candidate, 0.67).players.some((a) => a.defense?.wall),
  )!;
  const at = (p: number) =>
    chooseShot("automatic", {
      phase: "field",
      kind: play.kind,
      frame: sampleBroadcastPlay(play, p),
      reducedMotion: false,
    });
  expect(at(0.674)).toBe("outfield");
  expect(at(0.683)).toBe("outfield");
  expect(at(0.7)).toBe("runner");
});
