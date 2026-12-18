import { type BroadcastPlay, createBroadcastSnapshot } from "@feat/gameplay/broadcast/model";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import { CrowdDirector } from "./crowdDirector";

const snapshot = createBroadcastSnapshot(createFreshGameState(["Away", "Home"]));
const play: BroadcastPlay = {
  eventKey: "home",
  before: { ...snapshot, atBat: 1, balls: 3, strikes: 2 },
  after: { ...snapshot, score: [0, 1] },
  kind: "home-run",
  contact: "deep",
  halfChanged: false,
  intentionalWalk: false,
  walkOff: false,
  swung: true,
};
const pitch = {
  play,
  progress: 0.28,
  delta: 50,
  liveFrame: true,
  paused: false,
  replay: false,
  reducedMotion: false,
};
const result = { ...pitch, progress: 1 };
const rest = { ...result, liveFrame: false, delta: 400 };

describe("stadium audience", () => {
  it("shares a live organ answer only with a visible changeover", () => {
    const music = { ready: 1, clap: 0.9, cheer: 0 };
    const change = {
      ...result,
      music,
      snapshot,
      frame: {
        phase: "reset" as const,
        players: [],
        ball: [0, 0, 0] as [number, number, number],
        transition: {
          kind: "changeover" as const,
          phase: "entertainment" as const,
          progress: 0.45,
        },
      },
    };
    const crowd = new CrowdDirector();
    expect(crowd.sample(change).music).toEqual(music);
    expect(crowd.sample({ ...change, replay: true }).music).toBeUndefined();
    expect(crowd.sample({ ...change, reducedMotion: true }).music).toBeUndefined();
    expect(crowd.sample({ ...pitch, music }).music).toBeUndefined();
  });
  it("follows visible flight without hinting whether a deep drive stays in the park", () => {
    const frame = { players: [], phase: "field", ball: [10, 24, 86] } as const;
    const props = {
      ...pitch,
      snapshot,
      progress: 0.58,
      frame: { ...frame, players: [], ball: [...frame.ball] as [number, number, number] },
    };
    const drive = new CrowdDirector().sample(props);
    const out = new CrowdDirector().sample({ ...props, play: { ...play, kind: "flyout" } });
    expect(drive).toEqual(out);
    expect(drive.anticipation).toBeGreaterThan(0.9);
    expect(drive.reaction).toBe(0);
    expect(drive.ball).toEqual(frame.ball);
    const stretch = new CrowdDirector().sample({
      ...props,
      play: null,
      frame: {
        ...props.frame,
        phase: "reset",
        transition: { kind: "changeover", phase: "stretch", progress: 0.5 },
      },
    });
    expect(stretch.stretch).toBe(1);
    expect(stretch.ball).toBeUndefined();
  });
  it("leans in on the count and never signals a future result", () => {
    const crowd = new CrowdDirector();
    const strike = { ...play, kind: "strikeout" as const, after: snapshot };
    const frame = crowd.sample(pitch);
    expect(frame.anticipation).toBeGreaterThan(0.5);
    expect(frame).toEqual(new CrowdDirector().sample({ ...pitch, play: strike }));
    expect(crowd.sample({ ...pitch, progress: 0.669 }).reaction).toBe(0);
    crowd.sample({ ...pitch, progress: 0.67 });
    expect(crowd.sample(rest).reaction).toBe(1);
    expect(crowd.animating).toBe(true);
    for (let i = 0; i < 8; i++) crowd.sample(rest);
    expect(crowd.animating).toBe(false);
    expect(crowd.sample(rest).reaction).toBe(0);
  });

  it("freezes during pause and clears at a new pitch or forced settlement", () => {
    const crowd = new CrowdDirector();
    crowd.sample(result);
    const frame = crowd.sample(rest);
    expect(crowd.sample({ ...rest, paused: true })).toEqual(frame);
    expect(crowd.animating).toBe(false);
    expect(crowd.sample({ ...pitch, play: { ...play, eventKey: "next" } }).reaction).toBe(0);
    expect(crowd.sample({ ...rest, play: null }).reaction).toBe(0);
    expect(crowd.sample(rest).reaction).toBe(0);
    crowd.reset();
    expect(crowd.sample(rest).reaction).toBe(0);
    expect(crowd.sample({ ...result, reducedMotion: true })).toMatchObject({
      reducedMotion: true,
      reaction: 0,
      anticipation: 0,
    });
  });

  it("reconstructs a replay from its playhead, leaving a manual live play intact", () => {
    const crowd = new CrowdDirector();
    crowd.sample({ ...result, paused: true });
    const live = crowd.sample({ ...rest, paused: true });
    expect(live.reaction).toBeGreaterThan(0);
    const away: BroadcastPlay = {
      ...play,
      before: { ...snapshot, atBat: 0 },
      after: { ...snapshot, score: [1, 0] },
    };
    const replay = { ...result, play: away, progress: 0.68, replay: true };
    const last = crowd.sample(replay);
    expect(last.reaction).toBeLessThan(0);
    expect(crowd.sample({ ...replay, progress: 0.2 }).reaction).toBe(0);
    expect(Math.abs(crowd.sample({ ...replay, progress: 0.99 }).reaction)).toBe(0);
    expect(crowd.sample({ ...replay, delta: 99 })).toEqual(last);
    expect(crowd.sample({ ...rest, paused: true })).toEqual(live);
  });
});
