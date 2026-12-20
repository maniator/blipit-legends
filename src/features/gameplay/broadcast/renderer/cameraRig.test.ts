import type { BroadcastFrame } from "@feat/gameplay/broadcast/model";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";

import {
  type BroadcastPlay,
  createBroadcastSnapshot,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "../model";
import { broadcastPlayDuration, broadcastProgressAtElapsed } from "../model/play";
import { event, game, sequence } from "../model/transitionFixtures.testHelpers";
import { shotPose } from "./cameraDirector";
import { CameraRig } from "./cameraRig";
import { Replay } from "./replay";

const idle: BroadcastFrame = { players: [], ball: [0, 2, 18], phase: "pitch" };

describe("camera rig", () => {
  it.each(["double", "triple", "home-run"] as const)(
    "keeps every scorer and home in view on a bases-loaded %s",
    (kind) => {
      const bases: typeof game.baseRunnerIds = [null, null, null];
      if (kind !== "home-run") bases[kind === "double" ? 1 : 2] = "a0";
      const play = event(
        {
          ...game,
          pitchKey: 59,
          score: [1, 3],
          baseLayout: [1, 1, 1],
          baseRunnerIds: ["a8", "a7", "a6"],
        },
        {
          ...game,
          pitchKey: 60,
          score: [kind === "home-run" ? 5 : 4, 3],
          batterIndex: [1, 0],
          baseLayout: [0, Number(kind === "double"), Number(kind === "triple")],
          baseRunnerIds: bases,
        },
        { kind, contact: kind === "home-run" ? "deep" : "line" },
      );
      const duration = broadcastPlayDuration(6500, play);
      const delta = 1000 / 30;
      const rig = new CameraRig(document.createElement("canvas"), "automatic");
      try {
        for (const [width, height] of [
          [1440, 738],
          [320, 780],
        ]) {
          rig.resize(width, height);
          const seen = new Set<string>();
          let extent = 0;
          for (let ms = 0; ms < duration; ms += delta) {
            const p = broadcastProgressAtElapsed(6500, play, ms);
            const frame = sampleBroadcastPlay(play, p);
            rig.update({
              frame,
              kind,
              contact: play.contact,
              delta,
              seeking: ms === 0,
              reducedMotion: false,
            });
            if (p < 0.6) continue;
            rig.camera.updateMatrixWorld();
            for (const player of frame.players) {
              if (!player.runningHome && !(kind === "home-run" && player.role === "batter"))
                continue;
              const [x, , z] = player.position;
              if (Math.hypot(x, z) > 2) continue;
              seen.add(player.id);
              for (const point of [new Vector3(), new Vector3(x, 0, z), new Vector3(x, 1.8, z)]) {
                point.project(rig.camera);
                extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y), Math.abs(point.z));
              }
            }
          }
          expect(seen.size).toBe(kind === "home-run" ? 4 : 3);
          expect(extent).toBeLessThan(1);
        }
      } finally {
        rig.dispose();
      }
    },
  );

  it.each([1, 7])("protects the inning %d edit without losing a custom orbit", (inning) => {
    const cut = sequence({ ...game, inning }, { ...game, atBat: 1, inning });
    const canvas = document.createElement("canvas");
    const rig = new CameraRig(canvas, "free");
    rig.resize(360, 560);
    const show = (p: number) => {
      rig.update({ frame: sampleFieldTransition(cut, p), delta: 16, reducedMotion: true });
      rig.camera.updateMatrixWorld();
      return [...rig.camera.matrixWorld.elements, rig.camera.fov];
    };
    try {
      const original = show(0.12);
      canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", shiftKey: true }));
      const orbit = show(0.13);
      expect(orbit).not.toEqual(original);
      const crowd = show(0.42);
      expect(rig.camera.position.z).toBeLessThan(-17);
      expect(show(0.58)).toEqual(crowd);
      const back = show(0.9);
      back.forEach((n, i) => expect(n).toBeCloseTo(orbit[i], 7));
      canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true }));
      expect(show(0.91)).not.toEqual(back);
    } finally {
      rig.dispose();
    }
  });

  it.each([
    [1280, 720],
    [360, 560],
  ])("separates each pair of teammates during handshakes at %d × %d", (width, height) => {
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(width, height);
    try {
      const ceremony = sequence(
        { ...game, inning: 9, atBat: 1 },
        {
          ...game,
          inning: 10,
          atBat: 0,
          score: [2, 1],
          gameOver: true,
        },
      );
      const frame = sampleFieldTransition(ceremony, 0.52);
      rig.update({ frame, delta: 16, reducedMotion: false });
      rig.camera.updateMatrixWorld();
      const positions = frame.players.map((p) => {
        const point = new Vector3(...p.position);
        point.y += 1.1;
        return point.project(rig.camera);
      });
      for (let i = 0; i < 6; i += 2) {
        expect(Math.abs(positions[i].x - positions[i + 1].x)).toBeGreaterThan(0.08);
        expect(Math.max(Math.abs(positions[i].x), Math.abs(positions[i + 1].x))).toBeLessThan(0.94);
      }
    } finally {
      rig.dispose();
    }
  });

  it("establishes the bullpen and follows the departing pitcher before covering the dry load", () => {
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    try {
      const play = event(
        game,
        { ...game, activePitcherIdx: [0, 1] },
        {
          kind: "substitution",
          substitution: "pitcher",
          team: 1,
          playerInId: "reliefH",
          playerOutId: "starterH",
        },
      );
      for (const [progress, id] of [
        [0.05, "reliefH"],
        [0.27, "starterH"],
        [0.91, "reliefH"],
      ] as const) {
        const frame = sampleBroadcastPlay(play, progress);
        rig.update({ frame, kind: play.kind, delta: 1, reducedMotion: false });
        rig.camera.updateMatrixWorld();
        const focus = frame.players.find((player) => player.id === id)!;
        const position = new Vector3(...focus.position).project(rig.camera);
        expect(Math.abs(position.x)).toBeLessThan(0.03);
        expect(Math.abs(position.y)).toBeLessThan(0.65);
      }
    } finally {
      rig.dispose();
    }
  });
  it("cuts directly to the new subject on a presentation phase boundary", () => {
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    try {
      const move = (phase: "leaving" | "entering", x: number) => {
        const frame: BroadcastFrame = {
          ...idle,
          phase: "reset",
          transition: { kind: "substitution", phase, progress: 0.5, focus: [x, 0, 14] },
        };
        rig.update({ frame, kind: "substitution", delta: 1, reducedMotion: false });
        rig.camera.updateMatrixWorld();
        return new Vector3(x, 1.1, 14).project(rig.camera);
      };
      expect(move("leaving", -14).x).toBeCloseTo(0);
      expect(move("entering", -25).x).toBeCloseTo(0);
    } finally {
      rig.dispose();
    }
  });
  it("keeps accelerated and full-length throws, fouls and drives inside the portrait frame", () => {
    const before = createBroadcastSnapshot(createFreshGameState(["Home", "Away"]));
    const base: BroadcastPlay = {
      kind: "double-play",
      forceBase: 2,
      before,
      after: before,
      eventKey: "1",
      swung: true,
      contact: "ground",
      intentionalWalk: false,
      halfChanged: false,
      walkOff: false,
    };
    for (const [kind, contact] of [
      ["double-play", "ground"],
      ["home-run", "deep"],
      ["flyout", "deep"],
      ["foul", "fly"],
    ] as const) {
      const play: BroadcastPlay = {
        ...base,
        kind,
        contact,
        forceBase: kind === "double-play" ? 2 : undefined,
      };
      for (const frames of [21, 197]) {
        const rig = new CameraRig(document.createElement("canvas"), "automatic");
        rig.resize(360, 560);
        try {
          for (let i = 0; i < frames; i++) {
            const progress = i / frames;
            const frame = sampleBroadcastPlay(play, progress);
            rig.update({ frame, kind, delta: 34, reducedMotion: false });
            if (kind === "home-run" && progress > 0.67) continue;
            rig.camera.updateMatrixWorld();
            const { x, y, z } = new Vector3(...frame.ball).project(rig.camera);
            expect(Math.max(Math.abs(x), Math.abs(y)), kind + " " + i + "/" + frames).toBeLessThan(
              0.95,
            );
            expect(z).toBeLessThan(1);
          }
        } finally {
          rig.dispose();
        }
      }
    }
  });
  it.each([
    [1280, 720],
    [890, 600],
    [390, 510],
    [360, 560],
  ])("keeps both sides of the plate in view at %s by %s", (width, height) => {
    const before = createBroadcastSnapshot(createFreshGameState(["Home", "Away"]));
    const batter = before.players.find((p) => p.role === "batter")!;
    const play: BroadcastPlay = {
      kind: "ball",
      before,
      after: before,
      eventKey: "1",
      swung: false,
      contact: "fly",
      intentionalWalk: false,
      halfChanged: false,
      walkOff: false,
    };
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(width, height);
    try {
      for (const side of ["R", "L"] as const) {
        batter.handedness = side;
        batter.position[0] = side === "R" ? 0.87 : -0.87;
        for (const progress of [0, 0.16, 0.32, 0.36, 0.41, 0.65, 0.9]) {
          const frame = sampleBroadcastPlay(play, progress);
          rig.update({ frame, kind: play.kind, delta: 34, reducedMotion: false });
          rig.camera.updateMatrixWorld();
          expect(Math.sign(rig.camera.position.x)).toBe(Math.sign(batter.position[0]));
          const points = [
            frame.ball,
            ...frame.players
              .filter((p) => ["batter", "pitcher", "catcher"].includes(p.role))
              .map((p) => p.position),
          ];
          for (const point of points) {
            const ndc = new Vector3(...point).project(rig.camera);
            expect(Math.abs(ndc.x)).toBeLessThan(0.9);
            expect(Math.abs(ndc.y)).toBeLessThan(0.9);
          }
          // Reserve the bottom controls and top scorebug. Keep a full
          // pitching stride and the hitter's head inside the picture.
          for (const actor of frame.players.filter(
            (p) => p.role === "pitcher" || p.role === "batter",
          )) {
            const feet = new Vector3(...actor.position);
            const head = feet.clone().add(new Vector3(0, 1.9, 0));
            const bottom = ((1 - feet.project(rig.camera).y) * height) / 2;
            const top = ((1 - head.project(rig.camera).y) * height) / 2;
            expect(bottom).toBeLessThan(height - 52);
            expect(top).toBeGreaterThan(54);
            expect(bottom - top).toBeGreaterThan(height * 0.2);
          }
        }
      }
    } finally {
      rig.dispose();
    }
  });
  it("resizes projection, switches director cuts and supports reduced motion", () => {
    const canvas = document.createElement("canvas");
    const rig = new CameraRig(canvas, "automatic");
    rig.resize(640, 320);
    expect(rig.camera.aspect).toBe(2);
    rig.update({ frame: idle, kind: "home-run", delta: 400, reducedMotion: false });
    expect(rig.camera.position.z).toBe(62);
    const action: BroadcastFrame = { ...idle, phase: "field", ball: [8, 15, 62] };
    rig.update({ frame: action, kind: "home-run", delta: 10, reducedMotion: false });
    expect(rig.camera.position.z).toBe(62);
    rig.update({ frame: action, kind: "home-run", delta: 350, reducedMotion: false });
    // Even without a pursuer, hold the same home-side camera used to
    // keep the playing surface visible behind a deep drive.
    expect(rig.camera.position.toArray()).toEqual([30, 31, -16]);
    rig.camera.updateMatrixWorld();
    const projected = new Vector3(...action.ball).project(rig.camera);
    expect(Math.abs(projected.y)).toBeLessThan(0.9);
    const initial = rig.camera.quaternion.clone();
    rig.update({
      frame: { ...action, ball: [14, 11, 86] },
      kind: "home-run",
      delta: 40,
      reducedMotion: false,
    });
    expect(rig.camera.quaternion.equals(initial)).toBe(false);
    rig.update({ frame: action, kind: "home-run", delta: 10, reducedMotion: true });
    expect(rig.camera.position.toArray()).toEqual([1.8, 30, -28]);
    rig.dispose();
  });

  it.each([
    [320, 780, 19, 0.161, "double", "line", "curveball"],
    [1024, 640, 29, 0.165, "double", "line", "curveball"],
    [1024, 640, 23, 0.193, "flyout", "fly", "fastball"],
  ] as const)(
    "keeps the ball in frame at %d × %d after seeking back to contact on pitch %d",
    (width, height, pitchKey, fraction, kind, contact, pitchType) => {
      const play = event(
        { ...game, pitchKey: pitchKey - 1 },
        { ...game, pitchKey },
        { kind, contact, pitchType },
      );
      const replay = new Replay();
      replay.remember(play);
      replay.start(play, true);
      const rig = new CameraRig(document.createElement("canvas"), "automatic");
      rig.resize(width, height);
      const delta = 1000 / 60;
      const draw = () => {
        const frame = sampleBroadcastPlay(play, replay.progress);
        rig.update({
          frame,
          kind,
          contact,
          delta,
          reducedMotion: false,
          replaying: true,
          seeking: !replay.animating,
        });
        rig.camera.updateMatrixWorld();
        return new Vector3(...frame.ball).project(rig.camera);
      };
      try {
        replay.seek(0.6);
        draw();
        // The flight and catch height change the length of the clip. Keep the
        // reported seek point covered and also start just before the actual cut.
        replay.seek(fraction);
        const projected = draw();
        expect(Math.max(...projected.toArray().map(Math.abs))).toBeLessThan(1);
        let before = fraction - 0.04;
        let after = fraction + 0.04;
        for (let i = 0; i < 9; i++) {
          const mid = (before + after) / 2;
          replay.seek(mid);
          draw();
          if (rig.camera.position.z === 62) before = mid;
          else after = mid;
        }
        replay.seek(before);
        draw();
        expect(rig.camera.position.z).toBe(62);
        replay.toggle();
        for (let i = 0; i < 6; i++) {
          replay.tick(delta);
          const { x, y, z } = draw();
          expect(Math.max(Math.abs(x), Math.abs(y), Math.abs(z))).toBeLessThan(1);
          if (i === 0) expect(rig.camera.position.z).not.toBe(62);
        }
      } finally {
        rig.dispose();
      }
    },
  );

  it("shows the exact lens and target in one paused replay frame, even when seeking in reverse", () => {
    const state = createFreshGameState(["away", "home"]);
    const play: BroadcastPlay = {
      kind: "flyout",
      eventKey: "sac",
      before: createBroadcastSnapshot({
        ...state,
        baseLayout: [0, 0, 1],
        baseRunnerIds: [null, null, "lead"],
      }),
      after: createBroadcastSnapshot({ ...state, score: [1, 0] }),
      swung: true,
      contact: "line",
      intentionalWalk: false,
      halfChanged: false,
      walkOff: false,
    };
    const rig = new CameraRig(document.createElement("canvas"), "automatic");
    rig.resize(1280, 720);
    try {
      for (const progress of [0.67, 0.93, 0.8, 0.52, 0.61, 0.93]) {
        const frame = sampleBroadcastPlay(play, progress);
        const shot = progress >= 0.8 ? "runner" : "outfield";
        const pose = shotPose(shot, frame.ball, frame.players, play.kind);
        rig.update({ frame, kind: play.kind, delta: 34, reducedMotion: false, seeking: true });
        expect(rig.camera.position.toArray()).toEqual(pose.position);
        expect(rig.camera.fov).toBeCloseTo(pose.fov, 8);
        rig.camera.updateMatrixWorld();
        const { x, y } = new Vector3(...pose.target).project(rig.camera);
        expect(Math.hypot(x, y)).toBeLessThan(1e-8);
      }
    } finally {
      rig.dispose();
    }
  });

  it("activates keyboard and touch controls only in free view", () => {
    const canvas = document.createElement("canvas");
    const wake = vi.fn();
    const rig = new CameraRig(canvas, "wide", wake);
    rig.update({ frame: idle, delta: 34, reducedMotion: false });
    expect(canvas.tabIndex).toBe(-1);
    expect(canvas.style.touchAction).toBe("pan-y pinch-zoom");
    rig.setMode("free");
    rig.update({ frame: idle, delta: 34, reducedMotion: true });
    expect(canvas.tabIndex).toBe(0);
    expect(canvas.style.touchAction).toBe("none");
    expect(canvas.getAttribute("aria-label")).toContain("arrow keys orbit");
    wake.mockClear();
    rig.update({ frame: idle, delta: 34, reducedMotion: true });
    expect(wake).not.toHaveBeenCalled();
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const shortcut = new KeyboardEvent("keydown", { key: "+", cancelable: true, ...modifier });
      canvas.dispatchEvent(shortcut);
      expect(shortcut.defaultPrevented).toBe(false);
    }
    const position = rig.camera.position.clone();
    for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "+", "-"]) {
      const event = new KeyboardEvent("keydown", { key, cancelable: true });
      canvas.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    const event = new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true });
    canvas.dispatchEvent(event);
    rig.update({ frame: idle, delta: 34, reducedMotion: true });
    expect(rig.camera.position.equals(position)).toBe(false);
    expect(wake).toHaveBeenCalled();
    const beforePan = rig.camera.position.clone();
    const orientation = rig.camera.quaternion.clone();
    const pan = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      shiftKey: true,
      cancelable: true,
    });
    canvas.dispatchEvent(pan);
    expect(pan.defaultPrevented).toBe(true);
    expect(rig.camera.position.distanceTo(beforePan)).toBeGreaterThan(0.1);
    expect(rig.camera.quaternion.angleTo(orientation)).toBeLessThan(0.001);
    const panned = rig.camera.position.clone();
    rig.update({
      frame: { ...idle, phase: "field", ball: [8, 15, 62] },
      kind: "home-run",
      delta: 34,
      reducedMotion: false,
      seeking: true,
    });
    expect(rig.camera.position.distanceTo(panned)).toBeLessThan(1e-8);
    expect(rig.camera.quaternion.angleTo(orientation)).toBeLessThan(0.001);
    expect(rig.camera.position.toArray().every(Number.isFinite)).toBe(true);
    rig.setMode("pitcher");
    expect(canvas.tabIndex).toBe(-1);
    expect(canvas.style.touchAction).toBe("pan-y pinch-zoom");
    const pageKey = new KeyboardEvent("keydown", { key: "ArrowRight", cancelable: true });
    canvas.dispatchEvent(pageKey);
    expect(pageKey.defaultPrevented).toBe(false);
    rig.dispose();
  });
});
