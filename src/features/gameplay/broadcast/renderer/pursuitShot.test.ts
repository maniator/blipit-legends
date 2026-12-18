import { Vector3 } from "three";
import { expect, it } from "vitest";

import { sampleBroadcastPlay, type Vec3 } from "../model";
import { assignments } from "../model/coverage";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { chooseShot } from "./cameraDirector";
import { CameraRig } from "./cameraRig";

it("replays a catch from the opposite side without overriding a manual or reduced-motion camera", () => {
  const play = event(game, { ...game, pitchKey: 65 }, { kind: "flyout", contact: "deep" });
  const frame = sampleBroadcastPlay(play, 0.67);
  const rig = new CameraRig(document.createElement("canvas"), "automatic");
  rig.resize(1440, 847);
  const view = (replaying: boolean, reducedMotion = false) => {
    rig.update({
      frame,
      kind: play.kind,
      contact: play.contact,
      seeking: true,
      replaying,
      reducedMotion,
      delta: 33,
    });
    rig.camera.updateMatrixWorld();
    const near = new Vector3(...frame.ball).distanceTo(rig.camera.position);
    return {
      eye: rig.camera.position.toArray(),
      span: 2 * near * Math.tan((rig.camera.fov * Math.PI) / 360),
    };
  };
  try {
    const live = view(false);
    const reverse = view(true);
    expect(reverse.eye[0] * live.eye[0]).toBeLessThan(0);
    expect(reverse.span).toBeLessThan(live.span * 0.82);
    expect(view(false)).toEqual(live);
    expect(view(false, true)).toEqual(view(true, true));
    rig.setMode("outfield");
    expect(view(true)).toEqual(view(false));
  } finally {
    rig.dispose();
  }
});

it("keeps the ball and hands visible on backward and forward relay seeks", () => {
  const play = event(game, game, { kind: "double-play", contact: "ground", forceBase: 2 });
  const rig = new CameraRig(document.createElement("canvas"), "automatic");
  rig.resize(360, 560);
  try {
    for (const p of [0.69, 0.745, 0.818, 0.82, 0.88, 0.955, 0.88, 0.77, 0.69]) {
      const frame = sampleBroadcastPlay(play, p);
      rig.update({
        frame,
        kind: play.kind,
        delta: 16,
        seeking: true,
        replaying: true,
        reducedMotion: false,
      });
      rig.camera.updateMatrixWorld();
      const ball = new Vector3(...frame.ball).project(rig.camera);
      expect(Math.max(Math.abs(ball.x), Math.abs(ball.y))).toBeLessThan(0.75);
      const player = frame.players.find((a) => a.hands?.holding);
      if (!player) continue;
      const [x, y, z] = player.position;
      for (const height of [0, 2]) {
        const joint = new Vector3(x, y + height, z).project(rig.camera);
        expect(Math.max(Math.abs(joint.x), Math.abs(joint.y))).toBeLessThan(0.85);
      }
    }
  } finally {
    rig.dispose();
  }
});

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

it.each(["double", "triple"] as const)(
  "keeps runners live while a replay follows the %s return",
  (kind) => {
    for (const [w, h] of [
      [1440, 847],
      [360, 560],
    ]) {
      const rig = new CameraRig(document.createElement("canvas"), "automatic");
      rig.resize(w, h);
      try {
        for (const pitchKey of [1, 9, 15, 29, 44]) {
          const play = event(game, { ...game, pitchKey }, { kind, contact: "deep" });
          const [outfielder, cutoff] = assignments(play);
          for (let i = 0; i <= 55; i++) {
            const p = outfielder.catchAt + ((cutoff.catchAt - outfielder.catchAt) * i) / 55;
            const frame = sampleBroadcastPlay(play, p);
            expect(
              chooseShot("automatic", { kind, frame, phase: frame.phase, reducedMotion: false }),
            ).toBe("runner");
            rig.update({
              frame,
              kind,
              delta: 33,
              seeking: i === 0,
              replaying: true,
              reducedMotion: false,
            });
            rig.camera.updateMatrixWorld();
            const ball = new Vector3(...frame.ball).project(rig.camera);
            expect(
              Math.max(Math.abs(ball.x), Math.abs(ball.y)),
              pitchKey + " at " + p,
            ).toBeLessThan(0.94);
            const runner = frame.players.find((a) => a.role === "batter" && a.motion === "run");
            if (runner && p >= cutoff.catchAt - 0.018) {
              const [x, , z] = runner.position;
              for (const y of [0, 2]) {
                const point = new Vector3(x, y, z).project(rig.camera);
                expect(Math.max(Math.abs(point.x), Math.abs(point.y))).toBeLessThan(0.95);
              }
            }
          }
        }
      } finally {
        rig.dispose();
      }
    }
  },
);
