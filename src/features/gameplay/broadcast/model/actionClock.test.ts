import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import { chooseShot } from "../renderer/cameraDirector";
import { CueDirector } from "../renderer/cueDirector";
import { ATTEMPT, attemptCatch } from "./actionClock";
import { BASES, distanceXZ } from "./field";
import { createBroadcastSnapshot, sampleBroadcastPlay } from "./index";
import {
  broadcastElapsedAtProgress,
  broadcastOutcomeProgress,
  broadcastProgressAtElapsed,
} from "./play";
import type { BroadcastPlay } from "./types";

describe.each(["steal", "caught-stealing"] as const)("%s", (kind) => {
  it.each([2, 3] as const)(
    "shows the start, single possession and arrival at %i in live play and reverse seeks",
    (stealBase) => {
      const second = stealBase === 2;
      const before = createBroadcastSnapshot({
        ...createFreshGameState(["away", "home"]),
        baseLayout: second ? [1, 0, 1] : [1, 1, 0],
        baseRunnerIds: second ? ["Hunt", null, "other"] : ["other", "Hunt", null],
      });
      const play: BroadcastPlay = {
        before,
        after: before,
        kind,
        stealBase,
        eventKey: "attempt",
        swung: false,
        contact: "ground",
        halfChanged: false,
        walkOff: false,
        intentionalWalk: false,
      };
      const snapshot = JSON.stringify(play);
      const sample = (p: number) => sampleBroadcastPlay(play, p);
      const actor = (p: number) => sample(p).players.find((a) => a.id === "Hunt")!;
      const owner = (p: number) => sample(p).players.filter((a) => a.hands?.holding);
      const bag = BASES[stealBase];
      const cue = new CueDirector();
      const observe = (progress: number) =>
        cue.update({ play, progress, frame: sample(progress), silent: false });
      for (const p of [0, 0.03, 0.11, 0.21, 0.31, 0.55, 0.68, 0.88, 0.98]) {
        const frame = sample(p);
        expect(frame.players.filter((a) => a.attempt).map((a) => a.id)).toEqual(["Hunt"]);
        expect(
          chooseShot("automatic", { frame, kind, phase: frame.phase, reducedMotion: false }),
        ).toBe("runner");
        expect(frame.players.find((a) => a.id === "other")?.motion).toBe("lead");
      }
      expect(actor(0).position).toEqual(BASES[stealBase - 1]);
      expect(distanceXZ(actor(ATTEMPT.break).position, bag)).toBeGreaterThan(24);
      expect(actor(0.21).motion).toBe("run");
      expect(actor(0.21).strideWeight).toBeGreaterThan(0.5);
      expect(actor(0.21).strideWeight).toBeLessThanOrEqual(1);
      expect(owner(ATTEMPT.release)).toMatchObject([
        { role: "pitcher", motion: "stretch", hands: { holding: "throwing" } },
      ]);
      expect(owner(0.35)).toEqual([]);
      expect(owner(ATTEMPT.receive)).toMatchObject([
        { role: "catcher", hands: { holding: "glove" } },
      ]);
      expect(owner(ATTEMPT.throw)).toMatchObject([
        { role: "catcher", hands: { holding: "throwing" } },
      ]);
      expect(owner(0.7)).toEqual([]);
      const receipt = attemptCatch(stealBase);
      expect(owner(receipt - 0.001)).toHaveLength(0);
      expect(owner(receipt)).toMatchObject([{ role: "fielder", hands: { holding: "glove" } }]);
      const ms = (phase: number) => broadcastElapsedAtProgress(6500, play, phase);
      const flight = (ms(receipt) - ms(ATTEMPT.throw)) / 1000;
      expect(flight).toBeCloseTo(second ? 1.19 : 0.917, 2);
      const from = sample(ATTEMPT.throw).ball;
      const to = sample(receipt).ball;
      expect(to[1]).toBeLessThan(1.1);
      const speed = distanceXZ(from, to) / flight;
      expect(speed).toBeGreaterThan(28);
      expect(speed).toBeLessThan(36);
      const apex = sample((ATTEMPT.throw + receipt) / 2).ball[1];
      expect(apex - (from[1] + to[1]) / 2).toBeCloseTo((9.81 * flight ** 2) / 8, 3);
      expect(owner(ATTEMPT.catch)).toHaveLength(1);
      expect(observe(ATTEMPT.receive)).toBe("glove");
      expect(observe(receipt)).toBe("glove");
      expect(observe(ATTEMPT.catch)).not.toBe("glove");
      expect(broadcastOutcomeProgress(play)).toBe(kind === "steal" ? ATTEMPT.catch : ATTEMPT.tag);
      for (const marker of [
        ATTEMPT.release,
        ATTEMPT.receive,
        ATTEMPT.transfer,
        ATTEMPT.throw,
        receipt,
        ATTEMPT.catch,
        ATTEMPT.tag,
      ]) {
        const start = sample(marker - 0.000001).ball,
          end = sample(marker + 0.000001).ball;
        expect(Math.hypot(...start.map((n, i) => n - end[i])), String(marker)).toBeLessThan(0.003);
      }
      for (const speed of [700, 1200, 2200, 6500, 9000]) {
        for (const p of [0, ...Object.values(ATTEMPT), 1].reverse()) {
          const ms = broadcastElapsedAtProgress(speed, play, p);
          expect(broadcastProgressAtElapsed(speed, play, ms)).toBeCloseTo(p, 7);
        }
      }
      expect(broadcastProgressAtElapsed(150, play, 0)).toBe(1);
      expect(JSON.stringify(play)).toEqual(snapshot);
    },
  );
});
