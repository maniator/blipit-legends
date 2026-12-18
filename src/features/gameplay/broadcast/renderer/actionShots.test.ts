import { Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { type BroadcastPlay, hitsBackstop, sampleBroadcastPlay, type Vec3 } from "../model";
import { landingPoint } from "../model/spray";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { chooseShot } from "./cameraDirector";
import { CameraRig } from "./cameraRig";

function project(rig: CameraRig, point: Vec3) {
  const { x, y, z } = new Vector3(...point).project(rig.camera);
  expect(z).toBeLessThan(1);
  return Math.max(Math.abs(x), Math.abs(y));
}

const popup = event(game, game, { kind: "flyout", contact: "pop" });
const foul = event(game, game, { kind: "foul", swung: true });
function toSide(play: BroadcastPlay, side: number) {
  for (let pitchKey = 1; pitchKey < 128; pitchKey++) {
    const sample = { ...play, after: { ...play.after, pitchKey } };
    if (landingPoint(sample)[0] * side > 8) return sample;
  }
  throw new Error("Missing a lateral ball");
}

describe("automatic contact coverage", () => {
  it("holds the center-field shot for the start of the follow-through on a ground ball", () => {
    const play = event(game, game, { kind: "groundout", contact: "ground", forceBase: 1 });
    const shot = (p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      return chooseShot("automatic", {
        frame,
        kind: play.kind,
        phase: frame.phase,
        reducedMotion: false,
      });
    };
    expect(shot(0.39)).toBe("pitching");
    expect(shot(0.45)).toBe("infield");
  });

  it.each([
    [1440, 847],
    [360, 560],
    [320, 780],
  ])("keeps the first ground-ball hop in frame through the cut at %d by %d", (width, height) => {
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(width, height);
    try {
      for (const handedness of ["L", "R"] as const) {
        const before = {
          ...game,
          handednessByTeam: [{ a0: handedness }, {}] as typeof game.handednessByTeam,
        };
        const play = event(before, game, { kind: "groundout", contact: "ground", forceBase: 1 });
        for (let i = 350; i <= 455; i += 2) {
          const frame = sampleBroadcastPlay(play, i / 1000);
          rig.update({
            frame,
            kind: play.kind,
            contact: play.contact,
            delta: 16,
            reducedMotion: false,
            seeking: i === 350,
          });
          rig.camera.updateMatrixWorld();
          expect(project(rig, frame.ball), handedness + " at " + i).toBeLessThan(0.96);
        }
      }
    } finally {
      rig.dispose();
    }
  });

  it.each([
    [1440, 847, 210],
    [360, 560, 210],
    [360, 560, 24],
  ])(
    "keeps the receiver and the popup visible at %d × %d in %d frames",
    (width, height, frames) => {
      for (const side of [-1, 1]) {
        const play = toSide(popup, side);
        const receiver = sampleBroadcastPlay(play, 0.67).players.find((p) => p.hands?.holding)!;
        const rig = new CameraRig(document.createElement("canvas"), "automatic");
        rig.resize(width, height);
        try {
          for (let i = 0; i < frames; i++) {
            const frame = sampleBroadcastPlay(play, i / frames);
            rig.update({
              frame,
              kind: play.kind,
              contact: play.contact,
              delta: 33,
              reducedMotion: false,
            });
            rig.camera.updateMatrixWorld();
            expect(project(rig, frame.ball), "ball at " + i).toBeLessThan(0.94);
            if (i / frames < 0.39) continue;
            const [x, y, z] = frame.players.find((p) => p.id === receiver.id)!.position;
            expect(project(rig, [x, y, z]), "feet at " + i).toBeLessThan(0.86);
            expect(project(rig, [x, y + 1.95, z]), "head at " + i).toBeLessThan(0.86);
          }
        } finally {
          rig.dispose();
        }
      }
    },
  );

  it.each([-1, 1])(
    "tracks a foul toward side %d, then frames the call even on reverse seeks",
    (side) => {
      const play = toSide(foul, side);
      const rig = new CameraRig(document.createElement("canvas"), "automatic");
      rig.resize(1440, 847);
      try {
        for (const p of [0.42, 0.56, 0.67, 0.92, 0.69, 0.88]) {
          const frame = sampleBroadcastPlay(play, p);
          rig.update({ frame, kind: play.kind, delta: 16, reducedMotion: false, seeking: true });
          rig.camera.updateMatrixWorld();
          expect(project(rig, frame.ball)).toBeLessThan(0.92);
          expect(Math.abs(rig.camera.getWorldDirection(new Vector3()).y)).toBeLessThan(0.68);
          if (p < 0.85) continue;
          const ballX = new Vector3(...frame.ball).project(rig.camera).x;
          expect(Math.abs(ballX)).toBeGreaterThan(0.25);
          const [x, , z] = frame.players.find((player) => player.motion === "foul-call")!.position;
          expect(project(rig, [x, 1.3, z])).toBeLessThan(0.35);
          expect(rig.camera.fov).toBeLessThan(18);
        }
      } finally {
        rig.dispose();
      }
    },
  );

  it("holds the backstop view through the rebound before returning to the umpire", () => {
    const play = Array.from({ length: 128 }, (_, pitchKey) => ({
      ...foul,
      after: { ...foul.after, pitchKey },
    })).find(hitsBackstop)!;
    const shot = (p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      return chooseShot("automatic", {
        frame,
        kind: play.kind,
        phase: frame.phase,
        reducedMotion: false,
      });
    };
    expect(shot(0.815)).toBe("foul");
    expect(shot(0.88)).toBe("ruling");
  });

  it("keeps a popup over the mound tight enough to see the pitcher at its apex", () => {
    const play = Array.from({ length: 128 }, (_, pitchKey) => ({
      ...popup,
      after: { ...popup.after, pitchKey },
    })).find((p) => Math.abs(landingPoint(p)[0]) < 2)!;
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(1440, 847);
    try {
      const frame = sampleBroadcastPlay(play, 0.515);
      rig.update({
        frame,
        kind: play.kind,
        contact: play.contact,
        delta: 16,
        reducedMotion: false,
        seeking: true,
      });
      rig.camera.updateMatrixWorld();
      const pitcher = frame.players.find((player) => player.role === "pitcher")!;
      const [x, y, z] = pitcher.position;
      const head = new Vector3(x, y + 1.9, z).project(rig.camera);
      const feet = new Vector3(x, y, z).project(rig.camera);
      expect(((head.y - feet.y) * 847) / 2).toBeGreaterThan(58);
    } finally {
      rig.dispose();
    }
  });
});
