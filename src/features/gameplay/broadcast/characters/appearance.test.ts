import { getRngState, reinitSeed } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import { appearanceForId } from "./appearance";
import { animationPose } from "./poses";
import type { AnimationName } from "./types";

describe("broadcast athlete visuals", () => {
  it("keeps player identity stable independently of simulation randomness", () => {
    reinitSeed("19765");
    const seedState = getRngState();
    const first = appearanceForId("player-014");
    expect(appearanceForId("player-014")).toEqual(first);
    expect(appearanceForId("player-015")).not.toEqual(first);
    expect(getRngState()).toEqual(seedState);
    expect(first.height).toBeGreaterThanOrEqual(0.98);
    expect(first.height).toBeLessThanOrEqual(1.11);
    expect(first.skin).toBeGreaterThanOrEqual(0);
    expect(first.skin).toBeLessThan(3);
  });

  it("samples finite anatomical bone rotations for every presentation action", () => {
    const actions: AnimationName[] = [
      "idle",
      "pitch",
      "stretch",
      "swing",
      "bunt",
      "miss",
      "foul-call",
      "take",
      "run",
      "slide",
      "field",
      "catch",
      "throw",
      "celebrate",
      "walk",
      "call",
      "lead",
      "block",
      "tag",
      "dive",
      "jump",
      "check",
      "receive",
      "prepare",
    ];
    for (const action of actions) {
      for (const progress of [0, 0.2, 0.5, 0.75, 1]) {
        const pose = animationPose(action, progress, "fielder");
        expect(Object.keys(pose).length).toBeGreaterThan(1);
        expect(Object.values(pose).flat().every(Number.isFinite)).toBe(true);
      }
    }
    expect(animationPose("pitch", 0.33, "pitcher")).not.toEqual(
      animationPose("pitch", 0, "pitcher"),
    );
    expect(animationPose("swing", 0.54, "batter")).not.toEqual(
      animationPose("check", 0.54, "batter"),
    );
    expect(animationPose("idle", 0, "catcher")).not.toEqual(animationPose("idle", 0, "fielder"));
    expect(animationPose("idle", 0, "umpire")).not.toEqual(animationPose("idle", 0, "catcher"));
  });
});
