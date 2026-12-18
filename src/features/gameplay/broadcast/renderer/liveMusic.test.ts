import { describe, expect, it } from "vitest";

import { broadcastPlayDuration, createFieldTransition, fieldTransitionDuration } from "../model";
import { game, sequence } from "../model/transitionFixtures.testHelpers";
import { liveMusic } from "./liveMusic";
import { PlaybackClock } from "./playback";

const change = sequence(
  { ...game, inning: 6, outs: 2 },
  { ...game, inning: 6, atBat: 1, pitchKey: 99 },
);

describe("organ clock", () => {
  it.each([6500, 9000])(
    "carries the interlude across camera cuts at %d, never before the third out",
    (speed) => {
      const clock = new PlaybackClock();
      clock.update({
        play: change.play!,
        snapshot: change.snapshot,
        transition: change,
        speed,
        paused: false,
      });
      clock.tick(broadcastPlayDuration(speed, change.play!) - 10);
      expect(liveMusic(clock)).toBeUndefined();
      clock.tick(11);
      const cut = fieldTransitionDuration(speed, change);
      clock.tick(0.34 * cut);
      const walking = liveMusic(clock)!;
      expect(walking.song).toBe("break");
      expect(walking.park).toBe(game.teams[1]);
      clock.tick(0.09 * cut);
      expect(liveMusic(clock)?.key).toBe(walking.key);
      expect(liveMusic(clock)!.elapsed - walking.elapsed).toBeCloseTo((0.09 * cut) / 1000);
      clock.finish();
      expect(liveMusic(clock)).toBeUndefined();
    },
  );

  it("scores only live introductions, never a restored or abbreviated one", () => {
    const clock = new PlaybackClock();
    const snapshot = { ...change.snapshot, pitchKey: 0, inning: 1, atBat: 0 } as const;
    const transition = createFieldTransition(snapshot);
    const initial = { snapshot, play: null, transition, speed: 6500, paused: false };
    clock.update(initial);
    // Cold GPU startup can leave seconds between the first two draws.
    // The renderer caps the first step at 34 ms and the next at 100 ms.
    clock.tick(34);
    const first = liveMusic(clock);
    expect(first?.song).toBe("opening");
    expect(first?.elapsed).toBeCloseTo(0.034);
    clock.tick(100);
    expect(liveMusic(clock)).toMatchObject({ key: first!.key, song: "opening" });
    expect(liveMusic(clock)?.elapsed).toBeCloseTo(0.134);
    clock.update({ ...initial, paused: true });
    expect(liveMusic(clock)).toBeUndefined();
    clock.update({ ...initial, speed: 2200 });
    expect(liveMusic(clock)).toBeUndefined();
    clock.update({ ...initial, transition: null });
    expect(liveMusic(clock)).toBeUndefined();
  });

  it("reserves the tension turn for a known count after the strike has been presented", () => {
    const clock = new PlaybackClock();
    const play = {
      ...change.play!,
      kind: "called-strike",
      halfChanged: false,
      before: { ...change.play!.before, inning: 9, strikes: 1, score: [0, 0] as [number, number] },
      after: { ...change.play!.before, inning: 9, strikes: 2, score: [0, 0] as [number, number] },
    } as const;
    clock.update({ play, snapshot: play.after, speed: 6500, paused: false });
    clock.tick(1450);
    expect(liveMusic(clock)).toBeUndefined();
    clock.tick(940);
    expect(liveMusic(clock)?.song).toBe("tension");
    clock.tick(5000);
    expect(liveMusic(clock)).toBeUndefined();
  });
});
