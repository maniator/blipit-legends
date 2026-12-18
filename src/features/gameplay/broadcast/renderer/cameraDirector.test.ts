import { describe, expect, it } from "vitest";

import { chooseShot, shotPose } from "./cameraDirector";

describe("broadcast director", () => {
  it("honors manual camera choices", () => {
    expect(chooseShot("wide", { phase: "pitch", kind: "single", reducedMotion: false })).toBe(
      "wide",
    );
    expect(chooseShot("free", { phase: "reset", kind: "single", reducedMotion: true })).toBe(
      "free",
    );
  });
  it("cuts to action only for actual simulated contact", () => {
    expect(chooseShot("automatic", { phase: "pitch", kind: "single", reducedMotion: false })).toBe(
      "pitching",
    );
    expect(
      chooseShot("automatic", { phase: "field", kind: "home-run", reducedMotion: false }),
    ).toBe("outfield");
    expect(
      chooseShot("automatic", { phase: "field", kind: "groundout", reducedMotion: false }),
    ).toBe("infield");
    expect(chooseShot("automatic", { phase: "field", kind: "steal", reducedMotion: false })).toBe(
      "runner",
    );
    expect(chooseShot("automatic", { phase: "field", kind: "ball", reducedMotion: false })).toBe(
      "pitching",
    );
    expect(chooseShot("automatic", { phase: "field", kind: "home-run", reducedMotion: true })).toBe(
      "wide",
    );
  });
  it("tracks the ball for infield, outfield and runner shots", () => {
    const first = shotPose("outfield", [5, 9, 70]);
    const second = shotPose("outfield", [12, 3, 82]);
    expect(first.target).not.toEqual(second.target);
    expect(first.position).toEqual(second.position);
    expect(shotPose("runner", [10, 0, 15]).target[1]).toBeGreaterThan(0.5);
  });
});
