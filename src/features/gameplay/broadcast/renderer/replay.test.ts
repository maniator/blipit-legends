import {
  broadcastElapsedAtProgress,
  type BroadcastPlay,
  broadcastPlayDuration,
  type BroadcastSnapshot,
} from "@feat/gameplay/broadcast/model";
import { BASES, distanceXZ } from "@feat/gameplay/broadcast/model/field";
import { sampleBroadcastPlay } from "@feat/gameplay/broadcast/model/movement";
import { event, game } from "@feat/gameplay/broadcast/model/transitionFixtures.testHelpers";
import { describe, expect, it, vi } from "vitest";

import { PlaybackClock } from "./playback";
import { drawProgress, Replay, revealProgress } from "./replay";

const before = Object.freeze<BroadcastSnapshot>({
  teams: ["a", "b"],
  teamLabels: ["Away", "Home"],
  pitchKey: 1,
  balls: 0,
  strikes: 0,
  outs: 0,
  gameOver: false,
  defensiveShift: false,
  gameId: "spring",
  players: [],
  score: [1, 0],
  inning: 3,
  atBat: 0,
});
const after = Object.freeze<BroadcastSnapshot>({ ...before, pitchKey: 2, score: [2, 0] });
const homer = Object.freeze({ before, after, kind: "home-run", eventKey: "hr" }) as BroadcastPlay;
const pitch = { before: after, after, kind: "ball", eventKey: "pitch" } as BroadcastPlay;

describe("instant replay", () => {
  it.each([false, true])(
    "holds a tag from second until third in live play and both seek directions (runner on first %s)",
    (first) => {
      const start: typeof game = {
        ...game,
        inning: 5,
        atBat: 1,
        outs: 1,
        baseLayout: [first ? 1 : 0, 1, 0],
        baseRunnerIds: [first ? "h2" : null, "h1", null],
      };
      const play = event(
        start,
        {
          ...start,
          outs: 2,
          baseLayout: [first ? 1 : 0, 0, 1],
          baseRunnerIds: [first ? "h2" : null, null, "h1"],
        },
        { kind: "flyout", contact: "fly", pitchType: "fastball" },
      );
      const distance = (p: number) =>
        distanceXZ(
          BASES[3],
          sampleBroadcastPlay(play, p).players.find((a) => a.role === "runner" && a.base === 2)!
            .position,
        );
      expect(distance(0.685)).toBeGreaterThan(27);
      expect(distance(0.9)).toBeGreaterThan(7);
      expect(distance(0.98)).toBeCloseTo(0);
      const clock = new PlaybackClock();
      clock.update({ snapshot: play.after, play, speed: 6500, paused: false });
      const replay = new Replay();
      replay.remember(play);
      replay.start(play);
      const seek = (p: number) =>
        replay.seek(broadcastElapsedAtProgress(6500, play, p) / broadcastPlayDuration(6500, play));
      for (const p of [0.685, 0.9, 0.9799]) {
        clock.progress = p;
        expect(clock.takeVisibleResult()).toBeUndefined();
        expect(clock.takeOutcome(revealProgress(play))).toBeUndefined();
        seek(p);
        expect(replay.display()).toBe(play.before);
      }
      clock.progress = 0.98;
      expect(clock.takeOutcome(revealProgress(play))).toBe(play.eventKey);
      expect(clock.takeOutcome(revealProgress(play))).toBeUndefined();
      seek(0.9801);
      expect(replay.display()).toBe(play.after);
      seek(0.9);
      expect(replay.display()).toBe(play.before);
    },
  );
  it.each([
    ["fielder-choice", 2, "Out at second"],
    ["groundout", 1, "Out at first"],
  ] as const)(
    "shows the %s out before a runner moving from second reaches third",
    (kind, forceBase, title) => {
      const start: typeof game = {
        ...game,
        baseLayout: [1, 1, 0],
        baseRunnerIds: ["a8", "a7", null],
      };
      const choice = kind === "fielder-choice";
      const play = event(
        start,
        {
          ...start,
          outs: 1,
          baseLayout: choice ? [1, 0, 1] : [0, 1, 1],
          baseRunnerIds: choice ? ["a0", null, "a7"] : [null, "a8", "a7"],
        },
        { kind, forceBase, contact: "ground" },
      );
      const replay = new Replay();
      replay.remember(play);
      replay.start(play);
      const seek = (p: number) => {
        replay.seek(broadcastElapsedAtProgress(6500, play, p) / broadcastPlayDuration(6500, play));
        return replay.display();
      };
      const clock = new PlaybackClock();
      clock.update({ snapshot: play.after, play, speed: 6500, paused: false });
      const at = revealProgress(play);
      expect(at).toBe(0.98);
      clock.progress = 0.8199;
      expect(clock.takeVisibleResult()).toBeUndefined();
      expect(seek(clock.progress)).toBe(play.before);
      clock.progress = 0.82;
      expect(clock.takeVisibleResult()).toBe(play.eventKey);
      expect(clock.takeVisibleResult()).toBeUndefined();
      const out = seek(0.8201);
      expect(out).toMatchObject({ outs: 1, liveResult: { title } });
      const runners = out!.players.filter((p) => p.role === "runner").map((p) => p.id);
      expect(runners).toContain("a7");
      expect(runners.includes("a8")).toBe(!choice);
      expect(out!.players.some((p) => p.role === "runner" && p.base === 3)).toBe(false);
      for (const p of [0.82, 0.9, 0.9799]) {
        clock.progress = p;
        expect(clock.takeOutcome(at)).toBeUndefined();
        const runner = sampleBroadcastPlay(play, p).players.find((r) => r.id === "a7")!;
        expect(distanceXZ(BASES[3], runner.position)).toBeGreaterThan(0);
      }
      expect(seek(0.9799)).toBe(out);
      clock.progress = 0.98;
      expect(clock.takeOutcome(at)).toBe(play.eventKey);
      expect(clock.takeOutcome(at)).toBeUndefined();
      expect(seek(0.9801)).toBe(play.after);
      expect(seek(0.9)).toBe(out);
      expect(seek(0.8)).toBe(play.before);
    },
  );

  it("keeps a bounded last play and highlight, discarding both on load", () => {
    const replay = new Replay();
    replay.remember(homer);
    replay.remember(pitch);
    expect(replay.getState()).toMatchObject({ last: pitch, highlight: homer, clip: null });
    replay.start(homer);
    replay.reset();
    expect(replay.getState()).toMatchObject({ last: null, highlight: null, clip: null });
    replay.start(homer);
    expect(replay.display()).toBeNull();
    replay.remember({ ...pitch, kind: "shift" });
    expect(replay.getState().last).toBeNull();
  });
  it("seeks both ways across the same result frame without changing either snapshot", () => {
    const replay = new Replay();
    const paint = vi.fn();
    const unsubscribe = replay.subscribe(paint);
    replay.remember(homer);
    replay.start(homer);
    expect(replay.display()).toBe(before);
    expect(replay.animating).toBe(true);
    replay.seek(1.2);
    expect(replay.display()).toBe(after);
    expect(replay.animating).toBe(false);
    expect(replay.progress).toBe(1);
    replay.seek(-1);
    expect(replay.display()).toBe(before);
    expect(replay.progress).toBe(0);
    replay.toggle();
    replay.tick(400);
    expect(replay.progress).toBeGreaterThan(0);
    replay.toggle();
    const paused = replay.progress;
    replay.tick(100000);
    expect(replay.progress).toBe(paused);
    replay.toggle();
    replay.tick(50000);
    expect(replay.animating).toBe(false);
    expect(replay.display()).toBe(after);
    replay.toggle();
    expect(replay.progress).toBe(0);
    expect(replay.display()).toBe(before);
    unsubscribe();
    paint.mockClear();
    replay.stop();
    expect(replay.display()).toBeNull();
    expect(paint).not.toHaveBeenCalled();
  });
  it("shows clearance once across a dropped frame without dragging a seek or a skip back to the wall", () => {
    expect(drawProgress(homer, 0.658, 0.694)).toBe(0.67);
    expect(drawProgress(homer, 0.67, 0.694)).toBe(0.694);
    expect(drawProgress(homer, 0.73, 0.73)).toBe(0.73);
    expect(drawProgress(homer, 0.72, 0.64)).toBe(0.64);
    expect(drawProgress(homer, 0.58, 1)).toBe(1);
    expect(drawProgress(pitch, 0.658, 0.694)).toBe(0.694);
  });

  it("shows a stable result at clearance in either direction and holds FINAL until the last frame", () => {
    const replay = new Replay();
    const walkOff = {
      ...homer,
      before: { ...before, inning: 9, atBat: 1 as const },
      after: {
        ...after,
        inning: 9,
        atBat: 1 as const,
        score: [1, 4] as [number, number],
        gameOver: true,
      },
      walkOff: true,
    };
    replay.remember(walkOff);
    replay.start(walkOff, true);
    replay.seek(0.85);
    const shown = replay.display();
    expect(shown).toMatchObject({ score: [1, 4], liveResult: { label: "Grand slam" } });
    expect(shown).toBe(replay.display());
    expect(shown?.gameOver).toBeFalsy();
    replay.seek(1);
    expect(replay.display()).toBe(walkOff.after);
    replay.seek(0.999);
    expect(replay.display()).toBe(shown);
    replay.seek(0.1);
    expect(replay.display()).toBe(walkOff.before);
  });

  it("starts reduced-motion playback still and uses the selected rate after explicit play", () => {
    const replay = new Replay();
    replay.remember(pitch);
    replay.start(pitch, true);
    replay.tick(1000);
    expect(replay.progress).toBe(0);
    replay.setRate(0.5);
    replay.toggle();
    replay.tick(800);
    const slow = replay.progress;
    replay.start(pitch);
    replay.setRate(1);
    replay.tick(400);
    expect(replay.progress).toBeCloseTo(slow);
    replay.remember(homer);
    expect(replay.display()).toBeNull();
  });
});
