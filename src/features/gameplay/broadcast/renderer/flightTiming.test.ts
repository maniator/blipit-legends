import { afterEach, expect, it, vi } from "vitest";

import { localBanks } from "../commentary/localBanks";
import * as booth from "../commentary/voiceBank";
import { BOOTH_CLIPS } from "../commentary/voiceIndex";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import type { BroadcastFrame } from "../model/types";
import { LiveCalls } from "./liveCalls";

afterEach(() => vi.restoreAllMocks());

it.each([
  ["studio", BOOTH_CLIPS],
  ["classic", localBanks.classic.clips],
  ["alternate", localBanks.alternate.clips],
] as const)(
  "connects the %s flight call to the catch or clearance, with no early verdict",
  (_, clips) => {
    vi.spyOn(booth, "availableClip").mockImplementation((name, seconds = Infinity) => {
      const key = name as booth.Clip;
      return clips[key][1] <= seconds ? key : undefined;
    });
    for (const speed of [6500, 9000]) {
      for (const kind of ["flyout", "home-run"] as const) {
        const after =
          kind === "flyout" ? { ...game, outs: 1 } : { ...game, score: [1, 0] as [number, number] };
        const play = event(game, after, { kind, contact: "deep", pitchType: "slider" });
        const calls = new LiveCalls();
        const landing = broadcastElapsedAtProgress(speed, play, 0.67);
        const heard = [];
        for (let ms = 2000; ms < landing; ms += 40) {
          const p = broadcastProgressAtElapsed(speed, play, ms);
          const frame = sampleBroadcastPlay(play, p);
          const call = calls.observe(frame, p, play, speed);
          if (!call) continue;
          heard.push(call);
          const cue = clips[call as booth.Clip];
          const gap = landing - ms - cue[1] * 1000;
          expect(call).toMatch(/^deep(Left|Right|Center|Flight)$/);
          expect(frame.ball[1]).toBeGreaterThan(13);
          expect(gap, kind + " at " + speed).toBeGreaterThanOrEqual(180);
          expect(gap, kind + " at " + speed).toBeLessThanOrEqual(500);
        }
        expect(heard, kind + " at " + speed).toHaveLength(1);
      }
    }
  },
);

it("drops a deep drive when frames skip past its safe window", () => {
  const play = event(game, game, { kind: "flyout", contact: "deep" });
  const calls = new LiveCalls();
  const landing = broadcastElapsedAtProgress(6500, play, 0.67);
  const frame: BroadcastFrame = { phase: "field", ball: [39, 24, 60], players: [] };
  for (const remaining of [2800, 850, 250]) {
    const p = broadcastProgressAtElapsed(6500, play, landing - remaining);
    expect(calls.observe(frame, p, play, 6500)).toBeUndefined();
  }
});

it("fits the longer left-field call on a high fly caught short, without calling a low ball deep", () => {
  const clips = localBanks.alternate.clips;
  vi.spyOn(booth, "availableClip").mockImplementation((name, seconds = Infinity) => {
    const key = name as booth.Clip;
    return clips[key][1] <= seconds ? key : undefined;
  });
  const play = event(
    game,
    { ...game, outs: 1 },
    { kind: "flyout", contact: "deep", pitchType: "slider" },
  );
  const landing = broadcastElapsedAtProgress(6500, play, 0.67);
  const calls = new LiveCalls();
  const observe = (remaining: number, ball: BroadcastFrame["ball"]) => {
    const p = broadcastProgressAtElapsed(6500, play, landing - remaining);
    return calls.observe({ phase: "field", ball, players: [] }, p, play, 6500);
  };
  expect(observe(1850, [17, 14, 30])).toBeUndefined();
  expect(observe(1800, [17, 28, 30])).toBe("deepLeft");
  // On this shorter carry the original 38 m trigger left only 1.494 s.
  expect(observe(1494, [18.77, 26.34, 33.11])).toBeUndefined();
});
