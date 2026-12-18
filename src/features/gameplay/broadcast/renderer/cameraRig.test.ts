import type { BroadcastFrame } from "@feat/gameplay/broadcast/model";
import { describe, expect, it, vi } from "vitest";

import { CameraRig } from "./cameraRig";

const idle: BroadcastFrame = { players: [], ball: [0, 2, 18], phase: "pitch" };

describe("camera rig", () => {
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
    expect(rig.camera.position.toArray()).toEqual([50, 25, 18]);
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

  it("activates keyboard and touch controls only in free view", () => {
    const canvas = document.createElement("canvas");
    const wake = vi.fn();
    const rig = new CameraRig(canvas, "wide", wake);
    rig.update({ frame: idle, delta: 34, reducedMotion: false });
    expect(canvas.tabIndex).toBe(-1);
    rig.setMode("free");
    rig.update({ frame: idle, delta: 34, reducedMotion: true });
    expect(canvas.tabIndex).toBe(0);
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
    rig.setMode("pitcher");
    expect(canvas.tabIndex).toBe(-1);
    const pageKey = new KeyboardEvent("keydown", { key: "ArrowRight", cancelable: true });
    canvas.dispatchEvent(pageKey);
    expect(pageKey.defaultPrevented).toBe(false);
    rig.dispose();
  });
});
