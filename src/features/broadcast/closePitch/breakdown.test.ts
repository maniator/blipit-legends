import { thrownPitch } from "@blipit/scene3d/renderer/zone/thrownPitch";
import type { Clip, DirectorListener } from "@feat/broadcast/director/Director";
import { Director, REPLAY_COMES_IN } from "@feat/broadcast/director/Director";
import { breakdownFor, breakdownNow, replaysFor } from "@feat/broadcast/director/replays";
import { boothRequests } from "@feat/broadcast/hooks/boothRequests";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import { breakdownAt, discussionTime } from "./breakdown";
import { closeLookOf } from "./closeLook";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const TV = { pacing: "realistic", enabled: true, deciding: false } as const;

let events: PlayEvent[];
let scripts: PlayScript[];
/** Close pitches the broadcast shows again. */
let again: PlayScript[];
let strikeout: PlayScript;
beforeAll(async () => {
  events = await playNewEngineGame(3);
  let stage: Stage | null = null;
  scripts = events.map((event) => {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    return script;
  });
  again = scripts.filter((script) => breakdownFor(script, TV));
  strikeout = again.find(({ event }) => event.kind === "pitch" && event.result === "strikeout")!;
});

describe("the replay of a close pitch", () => {
  it("shows the pitch from the hand to the zone, and stands there to be argued about", () => {
    expect(again.length).toBeGreaterThan(5);
    for (const script of again) {
      const clip = breakdownFor(script, TV)!;
      const pitch = thrownPitch(script)!;
      expect(clip).toMatchObject({ to: pitch.cross, zone: true, shot: { kind: "plate_zone" } });
      expect(clip.from).toBeLessThan(pitch.release);
      const { breakdown, verdict } = discussionTime(clip);
      expect(breakdown).toBeGreaterThan(3);
      expect(breakdown + verdict).toBeLessThan(10);
    }
  });

  it("is only for pitches worth it, at a pace with time for it, for viewers who want replays", () => {
    for (const script of scripts) {
      const big = closeLookOf(script.event)?.level === "breakdown";
      expect(breakdownFor(script, TV) !== null).toBe(big && thrownPitch(script) !== null);
    }
    for (const script of again) {
      const ended = script.event.kind === "pitch" && script.event.result !== null;
      expect(breakdownFor(script, { ...TV, pacing: "brisk" }) !== null).toBe(ended);
      expect(breakdownFor(script, { ...TV, pacing: "fast" })).toBeNull();
      expect(breakdownFor(script, { ...TV, enabled: false })).toBeNull();
    }
  });

  it("comes after the call, and while the play still goes on", () => {
    for (const script of again) {
      const at = breakdownAt(script);
      expect(at).toBeGreaterThan(script.revealAt + 1);
      expect(at).toBeLessThanOrEqual(script.duration);
    }
  });

  it("asks the announcers to talk about it, after the call and never before", () => {
    const script = strikeout;
    const breakdown = breakdownFor(script, TV);
    const requests = boothRequests(script, { style: "television", rate: 1, breakdown });
    expect(requests.map(({ beat }) => beat).slice(-2)).toEqual(["breakdown", "verdict"]);
    for (const request of requests) {
      const open = request.presented === script.event.after;
      expect(request.close !== undefined).toBe(open);
      expect(request.shownAgain ?? false).toBe(open);
    }
    const plain = boothRequests(script, { style: "television", rate: 1 });
    expect(plain.map(({ beat }) => beat)).not.toContain("breakdown");
    expect(plain.some(({ shownAgain }) => shownAgain)).toBe(false);
  });
});

describe("cutting to it", () => {
  /** The strikeout on the air, up to the moment before the cut, with the next play waiting. */
  const setUp = (options: { deciding: boolean } = { deciding: false }) => {
    const said: string[] = [];
    const cues: string[] = [];
    const over = vi.fn((script: PlayScript): Clip[] | null =>
      replaysFor(script, { ...TV, ...options }),
    );
    const listener: DirectorListener = {
      cutAway: (script) => (breakdownFor(script, TV) ? breakdownAt(script) : null),
      onCutAway: (script) => breakdownNow(script, { ...TV, ...options }),
      onOver: over,
      onTalk: (beat) => said.push(beat),
      onCue: (cue, script) => cues.push(`${script.event.seq}:${cue.kind}:${cue.t}`),
    };
    const { event } = strikeout;
    const director = new Director("realistic", listener, event.seq - 1);
    director.enqueue([event]);
    const script = director.frame()!.script;
    while (director.frame()!.time < breakdownAt(script) - 0.06) director.advance(0.05);
    const next = events[events.indexOf(event) + 1];
    return { director, script, said, cues, over, next, options };
  };
  const live = (director: Director) => director.frame()!.replaying === false;

  it("happens soon after the call, talks at its moments, and goes back to the next play", () => {
    const { director, script, said, cues, over, next } = setUp();
    expect(director.snapshot()).toMatchObject({ revealed: script.event, replaying: false });
    let waited = 0;
    for (; live(director); waited += 0.05) director.advance(0.05);
    expect(waited).toBeLessThan(REPLAY_COMES_IN + 0.3);
    expect(director.frame()).toMatchObject({ zone: true, shot: { kind: "plate_zone" } });
    expect(said).toEqual(["breakdown"]);
    director.enqueue([next]);
    let seconds = 0;
    let stood = 0;
    const { cross } = thrownPitch(script)!;
    for (; !live(director); seconds += 0.05) {
      if (director.frame()!.time === cross) stood += 0.05;
      director.advance(0.05);
    }
    const { breakdown, verdict } = discussionTime(breakdownFor(script, TV)!);
    expect(said).toEqual(["breakdown", "verdict"]);
    expect(seconds).toBeCloseTo(breakdown + verdict, 0);
    expect(stood).toBeCloseTo(verdict, 0);
    // The play went on behind it, and everything in it still happened, once.
    const left = script.duration - director.frame()!.time;
    for (let gone = 0; gone < left - 0.05; gone += 0.05) director.advance(0.05);
    const heard = cues.filter((cue) => cue.startsWith(`${script.event.seq}:`));
    expect(heard).toHaveLength(script.cues.length);
    expect(new Set(heard).size).toBe(new Set(script.cues.map((c) => `${c.kind}:${c.t}`)).size);
    director.advance(0.3);
    expect(director.frame()!.script.event).toBe(next);
    // And it is not shown a second time when it ends.
    expect(over).not.toHaveBeenCalledWith(script);
  });

  it("keeps the play going behind it, but not over: the game waits to go on", () => {
    const { director, script } = setUp();
    while (live(director)) director.advance(0.05);
    while (!live(director)) {
      // Otherwise the manager could be asked something in the middle of it.
      expect(director.snapshot().settled).toBe(false);
      director.advance(0.05);
    }
    expect(director.frame()!.time).toBeGreaterThan(breakdownAt(script) + 5);
    for (let i = 0; i < 400 && !director.snapshot().settled; i++) director.advance(0.05);
    expect(director.snapshot().settled).toBe(true);
  });

  it("leaves the live picture where it is once the viewer asks for a replay", () => {
    for (const paused of [false, true]) {
      const { director } = setUp();
      while (live(director)) director.advance(0.05);
      director.advance(1);
      director.dropAutoReplay();
      if (paused) director.setPaused(true);
      const { time } = director.frame()!;
      director.startReplay();
      for (let i = 0; i < 10; i++) director.advance(0.1);
      expect(live(director)).toBe(false);
      director.endReplay();
      expect(director.frame()!.time).toBe(time);
    }
  });

  it("tells the picture that the pitch will be shown again, unless it won't", () => {
    expect(setUp().director.frame()!.shownAgain).toBe(true);
    const director = new Director("realistic", {}, strikeout.event.seq - 1);
    director.enqueue([strikeout.event]);
    expect(director.frame()!.shownAgain).toBe(false);
  });

  it("doesn't happen while a manager has a decision to make", () => {
    const { director, script, said, next } = setUp({ deciding: true });
    director.enqueue([next]);
    for (let t = 0; t < script.duration + 2; t += 0.05) {
      director.advance(0.05);
      expect(director.snapshot().replaying || director.snapshot().replayComing).toBe(false);
    }
    expect(said).toEqual([]);
    expect(director.frame()!.script.event).toBe(next);
  });

  it("ends when the viewer has seen enough, and when a game is paused", () => {
    for (const end of [
      (director: Director) => director.skip(),
      (director: Director) => director.dropAutoReplay(),
      (director: Director) => director.setPaused(true),
      (director: Director) => director.setPacing("fast"),
      (director: Director) => director.setPacing("instant"),
    ]) {
      const { director, script, next } = setUp();
      while (live(director)) director.advance(0.05);
      director.advance(1);
      end(director);
      expect(live(director)).toBe(true);
      director.setPaused(false);
      director.enqueue([next]);
      for (let i = 0; i < 1200 && !director.snapshot().settled; i++) {
        director.advance(0.05);
        expect(director.replay()?.script).not.toBe(script);
      }
      expect(director.snapshot()).toMatchObject({ settled: true, revealed: next });
    }
  });
});
