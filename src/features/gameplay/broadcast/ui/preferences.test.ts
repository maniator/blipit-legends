import { describe, expect, it } from "vitest";

import {
  broadcastVolume,
  CAMERA_OPTIONS,
  cameraMode,
  GRAPHICS_QUALITIES,
  graphicsQuality,
  timeOfDay,
  viewMode,
} from "./preferences";

describe("broadcast preferences", () => {
  it("opts in explicitly and rejects corrupted stored values", () => {
    expect(viewMode("broadcast")).toBe("broadcast");
    expect(viewMode("classic")).toBe("classic");
    expect(viewMode({ mode: "broadcast" })).toBe("classic");
    expect(viewMode(null)).toBe("classic");
  });

  it("validates all graphics and camera options", () => {
    expect(timeOfDay("stadium")).toBe("day");
    expect(timeOfDay("sunset")).toBe("sunset");
    expect(timeOfDay("night")).toBe("night");
    for (const quality of GRAPHICS_QUALITIES) expect(graphicsQuality(quality)).toBe(quality);
    for (const [camera] of CAMERA_OPTIONS) expect(cameraMode(camera)).toBe(camera);
    expect(graphicsQuality("invalid")).toBe("automatic");
    expect(cameraMode(false)).toBe("automatic");
  });
  it("migrates old toggles and clamps invalid sound settings", () => {
    expect(broadcastVolume(true)).toBe(1);
    expect(broadcastVolume(false)).toBe(0);
    expect(broadcastVolume(0.35)).toBe(0.35);
    expect(broadcastVolume(-1)).toBe(0);
    expect(broadcastVolume(8)).toBe(1);
    expect(broadcastVolume(NaN)).toBe(0);
    expect(broadcastVolume("on")).toBe(0);
  });
});
