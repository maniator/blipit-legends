import { Vector3 } from "three";
import { expect, it } from "vitest";

import { sampleBroadcastPlay } from "../model";
import { ATTEMPT } from "../model/actionClock";
import { BASES } from "../model/field";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { CameraRig } from "./cameraRig";

it.each(["L", "R"] as const)(
  "shows the mitt clear of a %s batter at receipt and transfer",
  (side) => {
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(1440, 810);
    try {
      for (const targetBase of [2, 3] as const) {
        const play = event(game, game, { kind: "steal", targetBase });
        const batter = play.before.players.find((a) => a.role === "batter")!;
        batter.handedness = side;
        batter.position[0] = side === "L" ? -0.87 : 0.87;
        play.before.players.push({
          ...batter,
          id: "breaker",
          role: "runner",
          base: targetBase - 1,
          position: BASES[targetBase - 1],
        });
        for (const progress of [ATTEMPT.receive, ATTEMPT.transfer, ATTEMPT.throw]) {
          const frame = sampleBroadcastPlay(play, progress);
          rig.update({ frame, kind: play.kind, seeking: true, reducedMotion: false, delta: 33 });
          rig.camera.updateMatrixWorld();
          const ball = new Vector3(...frame.ball).project(rig.camera);
          const torso = new Vector3(...batter.position).setY(frame.ball[1]).project(rig.camera);
          expect(Math.abs(ball.x - torso.x), targetBase + " " + progress).toBeGreaterThan(0.095);
          expect(Math.abs(ball.x)).toBeLessThan(0.7);
        }
      }
    } finally {
      rig.dispose();
    }
  },
);

it.each([
  [1440, 810],
  [390, 800],
])("frames the lane from the open side through the steal and tag at %i by %i", (width, height) => {
  const rig = new CameraRig(document.createElement("canvas"), "automatic");
  rig.resize(width, height);
  try {
    for (const targetBase of [2, 3] as const) {
      const before: typeof game = {
        ...game,
        baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
        baseRunnerIds: targetBase === 2 ? ["test", null, null] : [null, "Hunt", null],
      };
      for (const kind of ["steal", "caught-stealing"] as const) {
        const play = event(before, before, { kind, targetBase });
        for (let n = ATTEMPT.throw * 1000; n <= 995; n += 5) {
          const p = n / 1000;
          const frame = sampleBroadcastPlay(play, p);
          rig.update({
            frame,
            kind,
            seeking: true,
            replaying: true,
            reducedMotion: false,
            delta: 33,
          });
          rig.camera.updateMatrixWorld();
          const runner = frame.players.find((p) => p.attempt)!;
          if (p < ATTEMPT.throw + 0.02) {
            expect(rig.camera.position.z).toBeLessThan(0);
            continue;
          }
          const bag = new Vector3(...BASES[targetBase]);
          const lane = new Vector3(...BASES[targetBase - 1]).sub(bag).normalize();
          const eye = rig.camera.position.clone().sub(bag);
          expect(Math.abs(eye.clone().normalize().dot(lane))).toBeLessThan(0.18);
          const project = (point: Vector3) => point.clone().project(rig.camera);
          const at = new Vector3(...runner.position);
          const tail = runner.motion === "slide" ? 1.93 : 0.38;
          const label = [targetBase, kind, p].join(" ");
          for (const point of [bag, at.addScaledVector(lane, tail)]) {
            expect(Math.abs(project(point).x), label).toBeLessThan(0.98);
            expect(Math.abs(project(point).y), label).toBeLessThan(0.94);
          }
          if (p === ATTEMPT.tag) {
            const fielder = frame.players.find((p) => p.hands?.holding === "glove")!;
            expect(eye.dot(new Vector3(...fielder.position).sub(bag)), label).toBeLessThan(0);
          }
        }
      }
    }
  } finally {
    rig.dispose();
  }
});

it.each([
  [390, 800],
  [360, 844],
  [320, 740],
])("holds the pitcher and the break for third through release at %i by %i", (width, height) => {
  const rig = new CameraRig(document.createElement("canvas"), "automatic");
  rig.resize(width, height);
  const before: typeof game = {
    ...game,
    baseLayout: [0, 1, 0],
    baseRunnerIds: [null, "Hunt", null],
  };
  const play = event(before, before, { kind: "steal", targetBase: 3 });
  try {
    for (const seeking of [true, false]) {
      for (let n = 0; n <= 64; n++) {
        const frame = sampleBroadcastPlay(
          play,
          Math.min(ATTEMPT.release - 1e-6, (ATTEMPT.release * n) / 64),
        );
        rig.update({ frame, kind: play.kind, seeking, reducedMotion: false, delta: 33 });
        rig.camera.updateMatrixWorld();
        const pitcher = frame.players.find((p) => p.role === "pitcher")!;
        const runner = frame.players.find((p) => p.attempt)!;
        for (const target of [
          new Vector3(...frame.ball),
          new Vector3(...pitcher.position).setY(1.42),
          new Vector3(...runner.position).setY(1),
        ]) {
          const p = target.project(rig.camera);
          expect(Math.abs(p.x)).toBeLessThan(0.94);
          expect(Math.abs(p.y)).toBeLessThan(0.72);
        }
      }
    }
  } finally {
    rig.dispose();
  }
});
