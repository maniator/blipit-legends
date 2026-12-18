import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import { PITCH_CONTACT } from "./battery";
import { distanceXZ } from "./field";
import { createBroadcastSnapshot } from "./index";
import {
  broadcastElapsedAtProgress,
  broadcastPlayDuration,
  broadcastProgressAtElapsed,
} from "./play";
import { batterPose } from "./running";
import type { BroadcastPlay } from "./types";

const before = createBroadcastSnapshot(createFreshGameState(["Visitors", "Locals"]));
const batter = before.players.find((player) => player.role === "batter")!;

describe("extra-base running at broadcast pace", () => {
  it.each([
    ["double", 2, 2.0, 3],
    ["triple", 3, 2.4, 3.2],
    ["home-run", 4, 4, 5.2],
  ] as const)("separates %s hang time from running time", (kind, bases, min, max) => {
    const play: BroadcastPlay = {
      kind,
      eventKey: kind,
      before,
      after: before,
      contact: "deep",
      swung: true,
      halfChanged: false,
      walkOff: false,
      intentionalWalk: false,
    };
    const elapsed = (p: number) => broadcastElapsedAtProgress(6500, play, p);
    const contact = elapsed(PITCH_CONTACT);
    const air = (elapsed(0.67) - contact) / 1000;
    expect(air).toBeGreaterThan(min);
    expect(air).toBeLessThan(max);
    const arrival = elapsed(kind === "home-run" ? 0.94 : 0.98);
    expect(broadcastPlayDuration(9000, play)).toBeLessThan(32_000);
    let last = batter.position;
    let distance = 0;
    let peak = 0;
    let start = 0;
    for (let ms = contact; ms <= arrival; ms += 20) {
      const p = broadcastProgressAtElapsed(6500, play, ms);
      expect(elapsed(p)).toBeCloseTo(ms, 5);
      const step = batterPose(play, batter, p);
      const meters = distanceXZ(last, step.position);
      if (!start && meters > 0) start = ms;
      peak = Math.max(peak, meters * 50);
      distance += meters;
      last = step.position;
    }
    expect(start - contact).toBeGreaterThanOrEqual(350);
    expect(start - contact).toBeLessThan(800);
    expect(Math.abs(distance - bases * 27.432)).toBeLessThan(1.7);
    expect(peak).toBeLessThan(9.6);
    expect(peak).toBeGreaterThan(5);
  });
});
