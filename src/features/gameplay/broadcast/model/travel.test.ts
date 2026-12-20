import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import { BROADCAST_REALISTIC_PACE_MS, BROADCAST_SLOW_PACE_MS } from "../pacingConstants";
import { assignments } from "./coverage";
import { BASES, distanceXZ } from "./field";
import { releasePoint, TAG_CONTACT } from "./fielding";
import { createBroadcastSnapshot, sampleBroadcastPlay } from "./index";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import type { BroadcastPlay } from "./types";

const state = createFreshGameState(["away", "home"]);
const before = createBroadcastSnapshot(state);
const base: BroadcastPlay = {
  eventKey: "travel",
  before,
  after: before,
  kind: "groundout",
  contact: "ground",
  pitchType: "fastball",
  swung: true,
  intentionalWalk: false,
  halfChanged: false,
  walkOff: false,
};

describe.each([BROADCAST_REALISTIC_PACE_MS, BROADCAST_SLOW_PACE_MS])(
  "baseball travel at pace %i",
  (speed) => {
    const seconds = (play: BroadcastPlay, phase: number) =>
      broadcastElapsedAtProgress(speed, play, phase) / 1000;

    it("gives the corner infielder time to exchange and throw across the diamond", () => {
      for (const forceBase of [1, 3] as const) {
        for (let pitchKey = 1; pitchKey <= 150; pitchKey++) {
          const play: BroadcastPlay = {
            ...base,
            kind: forceBase === 1 ? "groundout" : "fielder-choice",
            after: { ...before, pitchKey },
            forceBase,
          };
          const [fielder, receiver] = assignments(play);
          const release = seconds(play, fielder.releaseAt!);
          const exchange = release - seconds(play, fielder.catchAt);
          const flight = seconds(play, receiver.catchAt) - release;
          const velocity = distanceXZ(releasePoint(fielder), receiver.pocket) / flight;
          expect(exchange).toBeGreaterThan(0.3);
          expect(velocity, fielder.player.slot + " pitch " + pitchKey).toBeLessThan(41);
          expect(sampleBroadcastPlay(play, 0.82).ball).toEqual(receiver.pocket);
        }
      }
    });

    it.each([
      ["flyout", "deep", 65],
      ["flyout", "line", 39],
      ["flyout", "fly", 3],
      ["flyout", "pop", 93],
      ["groundout", "ground", 35],
      ["double", "line", 150],
      ["triple", "deep", 166],
    ] as const)(
      "keeps every leg of a %s %s route in range (pitch %i)",
      (kind, contact, pitchKey) => {
        for (const defensiveShift of [false, true]) {
          const play: BroadcastPlay = {
            ...base,
            before: createBroadcastSnapshot({ ...state, defensiveShift }),
            after: { ...before, pitchKey },
            kind,
            contact,
            forceBase: kind === "groundout" ? 1 : undefined,
          };
          const fielders = assignments(play);
          let previous = sampleBroadcastPlay(play, 0.36);
          let elapsed = seconds(play, 0.36);
          let peak = 0;
          for (let i = 37; i < 99; i++) {
            const time = seconds(play, i / 100);
            const frame = sampleBroadcastPlay(play, i / 100);
            for (const { player } of fielders) {
              const from = previous.players.find((p) => p.id === player.id)!;
              const to = frame.players.find((p) => p.id === player.id)!;
              peak = Math.max(peak, distanceXZ(from.position, to.position) / (time - elapsed));
            }
            previous = frame;
            elapsed = time;
          }
          expect(peak).toBeLessThan(9.6);
          expect(sampleBroadcastPlay(play, fielders[0].catchAt).ball).toEqual(fielders[0].pocket);
        }
      },
    );

    it.each(["single", "double"] as const)(
      "accounts for a scoring runner's lead on a %s",
      (kind) => {
        const first = kind === "double";
        const play: BroadcastPlay = {
          ...base,
          kind,
          pitchType: "curveball",
          contact: "line",
          before: createBroadcastSnapshot({
            ...state,
            baseLayout: first ? [1, 0, 0] : [0, 1, 0],
            baseRunnerIds: first ? ["runner", null, null] : [null, "runner", null],
          }),
          after: createBroadcastSnapshot({ ...state, score: [1, 0] }),
        };
        const runner = (p: number) =>
          sampleBroadcastPlay(play, p).players.find((s) => s.id === "runner")!;
        let previous = runner(0.36).position;
        let peak = 0;
        for (let i = 37; i <= 98; i++) {
          const point = runner(i / 100).position;
          const dt = seconds(play, i / 100) - seconds(play, (i - 1) / 100);
          peak = Math.max(peak, distanceXZ(previous, point) / dt);
          previous = point;
        }
        expect(peak).toBeLessThan(9.6);
        expect(previous).toEqual(BASES[4]);
      },
    );

    it.each([false, true])("jogs to first on ball four (intentional %s)", (intentionalWalk) => {
      const play: BroadcastPlay = { ...base, kind: "walk", swung: false, intentionalWalk };
      const batter = (p: number) =>
        sampleBroadcastPlay(play, p).players.find((player) => player.role === "batter")!;
      let last = batter(0);
      let start = 0;
      let peak = 0;
      const arrival = seconds(play, 0.98);
      for (let ms = 20; ms < arrival * 1000; ms += 20) {
        const current = batter(broadcastProgressAtElapsed(speed, play, ms));
        const distance = distanceXZ(current.position, last.position);
        if (distance && !start) start = ms / 1000;
        peak = Math.max(peak, distance * 50);
        last = current;
      }
      // Both broadcast settings now use actual elapsed playing time.
      const jog = arrival - start;
      expect(jog).toBeGreaterThan(6);
      expect(jog).toBeLessThan(7.2);
      expect(peak).toBeLessThan(5.4);
      expect(batter(0.72).motion).toBe("run");
      expect(batter(0.98).position).toEqual(BASES[1]);
    });

    it.each([2, 3] as const)("decelerates into a short slide at base %i", (stealBase) => {
      const first = stealBase === 2;
      const before = createBroadcastSnapshot({
        ...state,
        baseLayout: first ? [1, 0, 0] : [0, 1, 0],
        baseRunnerIds: first ? ["runner", null, null] : [null, "runner", null],
      });
      for (const kind of ["steal", "caught-stealing"] as const) {
        const play: BroadcastPlay = { ...base, before, stealBase, kind };
        const runner = (p: number) =>
          sampleBroadcastPlay(play, p).players.find((s) => s.id === "runner")!;
        const arrival = kind === "steal" ? 0.78 : TAG_CONTACT;
        const last = runner(arrival).position;
        let slide = 0;
        let peak = 0;
        for (let i = 1; i <= 199; i++) {
          const p = i / 200;
          const step = runner(p);
          if (step.motion === "slide" && !slide) slide = distanceXZ(step.position, last);
          const dt = seconds(play, p) - seconds(play, p - 0.005);
          peak = Math.max(peak, distanceXZ(step.position, runner(p - 0.005).position) / dt);
        }
        expect(slide).toBeGreaterThan(2);
        expect(slide).toBeLessThan(4.6);
        expect(peak).toBeLessThan(9.6);
        expect(distanceXZ(last, runner(arrival - 0.01).position)).toBeLessThan(0.13);
        expect(distanceXZ(last, BASES[stealBase])).toBeCloseTo(kind === "steal" ? 0 : 0.36);
        expect(runner(arrival).motionProgress).toBeCloseTo(0.72);
        expect(runner(0.99).motionProgress).toBeGreaterThan(0.9);
        expect(runner(0.99).position).toEqual(last);
        if (kind === "caught-stealing") {
          const ball = sampleBroadcastPlay(play, TAG_CONTACT).ball;
          const style = runner(arrival).hands?.slide?.style;
          const offset = distanceXZ(last, ball);
          // Check the ball inside the web separately from leather contact
          // (stealRecovery.test.ts). The shoe takes an outside tag. On a
          // hand tag the web trails the fingertips along the baseline.
          const lane = BASES[stealBase];
          const along =
            ((lane[0] - last[0]) * (ball[0] - last[0]) +
              (lane[2] - last[2]) * (ball[2] - last[2])) /
            0.36;
          expect(style).toBe(first ? "headfirst" : "feet-first");
          if (style === "feet-first") {
            expect(along).toBeCloseTo(0, 3);
            expect(offset).toBeCloseTo(0.115, 3);
          } else {
            expect(along).toBeCloseTo(-0.02, 3);
            expect(offset).toBeCloseTo(0.02, 3);
          }
        }
      }
    });
  },
);
