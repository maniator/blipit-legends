import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import { BASES, DEFENSE } from "./field";
import { sampleBroadcastPlay } from "./movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import { createBroadcastSnapshot } from "./snapshot";
import { landingPoint, PITCH_CONTACT, RELEASE, sampleBall } from "./trajectory";
import type { BroadcastPlay, Vec3 } from "./types";

const before = createBroadcastSnapshot(createFreshGameState(["A", "B"]));
const play: BroadcastPlay = {
  before,
  after: { ...before, pitchKey: 1 },
  kind: "ball",
  contact: "fly",
  pitchType: "fastball",
  swung: false,
  intentionalWalk: false,
  walkOff: false,
  halfChanged: false,
  eventKey: "test",
};
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("gameplay pitch paths", () => {
  it("distinguishes pitch flight time without altering contact across playback speeds", () => {
    for (const speed of [6500, 9000]) {
      const times = ["fastball", "slider", "changeup", "curveball"].map((type) => {
        const outcome = { ...play, pitchType: type as BroadcastPlay["pitchType"] };
        const arrival = broadcastElapsedAtProgress(speed, outcome, PITCH_CONTACT);
        expect(broadcastProgressAtElapsed(speed, outcome, arrival)).toBeCloseTo(PITCH_CONTACT);
        expect(
          distance(
            sampleBall(outcome, broadcastProgressAtElapsed(speed, outcome, arrival)),
            sampleBall(outcome, PITCH_CONTACT),
          ),
        ).toBeLessThan(0.001);
        return arrival - broadcastElapsedAtProgress(speed, outcome, RELEASE);
      });
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(new Set(times).size).toBe(4);
    }
  });
  it("keeps pitch contact continuous at release, catch, transfer and return", () => {
    for (const kind of ["called-strike", "swinging-strike", "strikeout", "ball", "walk"] as const) {
      const pitch = { ...play, kind };
      const beforeContact = sampleBall(pitch, 0.33);
      expect(beforeContact[2]).toBeGreaterThan(0);
      const atContact = sampleBall(pitch, PITCH_CONTACT);
      expect(atContact[2]).toBeLessThan(-0.65);
      if (kind === "ball" || kind === "walk") expect(Math.abs(atContact[0])).toBeGreaterThan(0.27);
      else expect(Math.abs(atContact[0])).toBeLessThan(0.22);
      for (let i = 1; i < 1000; i++) {
        const p = i / 1000;
        const error = distance(sampleBall(pitch, p - 0.000001), sampleBall(pitch, p + 0.000001));
        if (error > 0.001) throw new Error(kind + " jumped " + error + "m at " + p);
      }
      expect(
        sampleBroadcastPlay(pitch, 0.6).players.find((p) => p.role === "catcher")?.motion,
      ).toBe("throw");
      expect(sampleBall(pitch, 0.91)[2]).toBeGreaterThan(17);
    }
  });
  it("does not pitch, block or return on intentional walks", () => {
    for (const p of [0.05, 0.25, 0.36, 0.55, 0.72, 0.9]) {
      const frame = sampleBroadcastPlay({ ...play, kind: "walk", intentionalWalk: true }, p);
      expect(
        frame.players.some((player) => ["pitch", "throw", "block"].includes(player.motion)),
      ).toBe(false);
    }
  });
  it("projects a foul back to the net and lets it drop instead of fielding it", () => {
    const fouls = Array.from({ length: 128 }, (_, pitchKey) => ({
      ...play,
      kind: "foul" as const,
      swung: true,
      after: { ...play.after, pitchKey },
    }));
    const backstop = fouls.find((foul) => landingPoint(foul)[2] === -17.5);
    expect(backstop).toBeDefined();
    expect(fouls.some((foul) => landingPoint(foul)[2] !== -17.5)).toBe(true);
    const collision = sampleBall(backstop!, 0.67);
    expect(Math.abs(collision[0])).toBeLessThan(5);
    expect(collision[1]).toBeGreaterThan(1.1);
    expect(collision[1]).toBeLessThan(8.6);
    expect(sampleBall(backstop!, 0.94)[2]).toBeGreaterThan(collision[2]);
    expect(sampleBall(backstop!, 0.94)[1]).toBeLessThan(collision[1]);
  });
  it("places first base on the catcher's right in Three's right-handed coordinate system", () => {
    expect(BASES[1][0]).toBeLessThan(0);
    expect(DEFENSE["1B"][0]).toBeLessThan(0);
    expect(DEFENSE.SS[0]).toBeGreaterThan(0);
    const batter = before.players.find((p) => p.role === "batter")!;
    expect(Math.sign(batter.position[0])).toBe(batter.handedness === "R" ? 1 : -1);
  });
});
