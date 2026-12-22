import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { castPlanned, castReplay } from "@blipit/scene3d/renderer/cameras/casting";
import { STATIONS } from "@blipit/scene3d/renderer/cameras/stations";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { Shot } from "@blipit/scene3d/timeline/types";
import { isSlide } from "@feat/broadcast/timeline/baserunning";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { PerspectiveCamera } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playUntil } from "@test/helpers/broadcast";

import { ending, filmGame } from "../regressions/games.testHelper";
import type { DirectorListener } from "./Director";
import { Director, REPLAY_COMES_IN } from "./Director";
import { replaysFor } from "./replays";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const LIKE_TV = { pacing: "realistic", enabled: true, deciding: false } as const;

let game: PlayScript[];
let events: PlayEvent[];
let big: PlayScript[];
beforeAll(() => {
  game = filmGame(42);
  events = game.map(({ event }) => event);
  big = game.filter((script) => replaysFor(script, LIKE_TV));
});

describe("Plays shown again by themselves", () => {
  it("are the big ones: some every inning, never most of the game", () => {
    expect(big.length).toBeGreaterThan(9);
    expect(big.length).toBeLessThan(game.length / 5);
    for (const { event } of game) {
      if (event.kind !== "pitch" || event.result !== "homerun" || event.endsGame) continue;
      expect(big.map((script) => script.event)).toContain(event);
    }
  });

  it("take a few seconds, stay inside the play and never repeat the live picture", () => {
    const more = [...filmGame(11), ...filmGame(3)].filter((script) => replaysFor(script, LIKE_TV));
    for (const script of [...big, ...more]) {
      const clips = replaysFor(script, LIKE_TV)!;
      const seconds = clips.reduce((sum, { from, to, rate }) => sum + (to - from) / rate, 0);
      expect(seconds).toBeGreaterThan(2);
      expect(seconds).toBeLessThan(16);
      for (const { from, to, shot } of clips) {
        expect(from).toBeGreaterThanOrEqual(0);
        expect(to).toBeLessThanOrEqual(script.duration);
        expect(to).toBeGreaterThan(from);
        const name = `#${script.event.seq} ${shot!.kind}`;
        const again = castReplay(script, { t: from, ...shot! }, to)!;
        script.shots.forEach(({ t }, i) => {
          const live = castPlanned(script, i);
          if (!live || t >= to || (script.shots[i + 1]?.t ?? Infinity) <= from) return;
          const metres = Math.hypot(...STATIONS[live].map((v, k) => v - STATIONS[again][k]));
          expect(metres, `${name}: ${again} after ${live}`).toBeGreaterThan(8);
        });
      }
    }
  });

  it("show the slide of a runner who is out from its start", () => {
    const forced = ending("fielders_choice");
    const plays = playUntil(3, { wanted: forced, count: 6 })
      .flat()
      .filter(forced)
      .map((event) => buildPlayScript(event, { stage: null, pacing: "realistic" }));
    let slides = 0;
    for (const script of plays) {
      // However small the play, as if it had been big enough to see again.
      const [clip] = replaysFor({ ...script, significance: 1 }, LIKE_TV) ?? [];
      if (clip?.shot!.kind !== "runner") continue;
      const { segments } = script.actors.find(({ role }) => role === clip.shot!.subject)!;
      const slide = segments.findLast(({ motion }) => isSlide(motion));
      if (!slide) continue;
      slides++;
      expect(clip.from).toBeLessThan(slide.t0);
      expect(clip.to).toBeGreaterThan(slide.t0 + 1);
    }
    expect(slides).toBeGreaterThan(0);
  });

  it("and live pictures look down on a base from across the field, clear of the net", () => {
    let bases = 0;
    const above = ({ kind, subject }: Omit<Shot, "t">): boolean =>
      kind === "infield_high" && subject !== null && subject !== "ball";
    for (const script of [...big, ...filmGame(11), ...filmGame(3)]) {
      const live = script.shots.flatMap((shot, i) =>
        above(shot) ? [{ who: shot.subject, t: shot.t + 1, station: castPlanned(script, i)! }] : [],
      );
      const again = (replaysFor(script, LIKE_TV) ?? []).flatMap(({ from, to, shot }) =>
        above(shot!)
          ? [{ who: shot!.subject, t: to, station: castReplay(script, { t: from, ...shot! }, to)! }]
          : [],
      );
      for (const { who, t, station } of [...live, ...again]) {
        const { at } = sampleRoot(script.actors.find(({ role }) => role === who)!, t);
        if (Math.abs(at[0]) < 10) continue;
        bases++;
        expect(Math.sign(STATIONS[station][0])).toBe(-Math.sign(at[0]));
      }
    }
    expect(bases).toBeGreaterThan(0);
  });

  it("are shown by the cameras they were planned for", () => {
    const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
    for (const script of big)
      for (const { from, to, shot } of replaysFor(script, LIKE_TV)!) {
        const rig = new CameraRig(camera);
        const view = { script, until: to, replaying: true, shot };
        rig.update({ ...view, time: from + 0.1, elapsed: 0.1 }, "auto", 0.1);
        const planned = STATIONS[castReplay(script, { t: from, ...shot! }, to)!];
        const metres = Math.hypot(...camera.position.toArray().map((v, i) => v - planned[i]));
        expect(metres, `#${script.event.seq} ${shot!.kind}`).toBeLessThan(0.1);
      }
  });

  it("are left out at Fast and Instant, on request, and while a manager has to decide", () => {
    for (const script of game) {
      for (const pacing of ["fast", "instant"] as const)
        expect(replaysFor(script, { ...LIKE_TV, pacing })).toBeNull();
      expect(replaysFor(script, { ...LIKE_TV, enabled: false })).toBeNull();
      expect(replaysFor(script, { ...LIKE_TV, deciding: true })).toBeNull();
    }
  });

  it("go to the base only when there was a slide", () => {
    const clips = (result: string, sliding: boolean) =>
      big
        .filter(({ event }) => event.kind === "pitch" && event.result === result)
        .filter(
          ({ actors }) =>
            sliding ===
            actors
              .find(({ role }) => role === "batter")!
              .segments.some(({ motion }) => motion.startsWith("slide")),
        )
        .map((script) => replaysFor(script, LIKE_TV)!.length);
    for (const result of ["double", "triple"]) {
      expect(clips(result, true).every((count) => count === 2)).toBe(true);
      expect(clips(result, false).every((count) => count === 1)).toBe(true);
    }
    expect(clips("double", false).length).toBeGreaterThan(0);
  });

  it("are the same every time a game is watched", () => {
    const again = game.filter((script) => replaysFor(script, LIKE_TV));
    expect(again).toEqual(big);
  });
});

describe("The director's automatic replays", () => {
  /** Shows one big play to its end, with another waiting behind it. */
  const afterBigPlay = (listener: DirectorListener = {}) => {
    const at = events.indexOf(big[0].event);
    const director = new Director(
      "realistic",
      { onOver: (script) => replaysFor(script, LIKE_TV), ...listener },
      events[at].seq - 1,
    );
    director.enqueue([events[at]]);
    while (!director.snapshot().replayComing && director.snapshot().canSkip) director.advance(0.05);
    expect(director.snapshot().replayComing).toBe(true);
    return { director, next: events[at + 1] };
  };
  const bring = (director: Director) => {
    director.advance(REPLAY_COMES_IN + 0.01);
    expect(director.snapshot().clip?.kind).toBe("auto");
  };

  it("starts once the play is over, and the next play waits for it without losing time", () => {
    const { director, next } = afterBigPlay();
    expect(director.snapshot().settled).toBe(true);
    bring(director);
    director.enqueue([next]);
    let seconds = 0;
    while (director.snapshot().replaying && seconds < 30) {
      director.advance(0.05);
      seconds += 0.05;
    }
    expect(seconds).toBeLessThan(17);
    expect(director.frame()?.script.event).toBe(next);
    expect(director.frame()?.time).toBeLessThan(0.1);
  });

  it("keeps the last picture up until the wipe has covered it", () => {
    const { director, next } = afterBigPlay();
    director.enqueue([next]);
    expect(director.frame()?.script.event).toBe(big[0].event);
    director.dropAutoReplay();
    director.advance(0.05);
    expect(director.frame()?.script.event).toBe(next);
  });

  it("never comes back for the same play, nor in a queue", () => {
    const onOver = vi.fn((script: PlayScript) => replaysFor(script, LIKE_TV));
    const { director } = afterBigPlay({ onOver });
    bring(director);
    director.dropAutoReplay();
    for (let i = 0; i < 100; i++) director.advance(0.1);
    expect(onOver).toHaveBeenCalledTimes(1);
    expect(director.snapshot()).toMatchObject({ replaying: false, replayComing: false });
  });

  it("ends at once when dropped, before or during it, and says whether there was one", () => {
    const early = afterBigPlay().director;
    expect(early.dropAutoReplay()).toBe(true);
    expect(early.snapshot().replayComing).toBe(false);
    const { director } = afterBigPlay();
    bring(director);
    expect(director.dropAutoReplay()).toBe(true);
    expect(director.snapshot()).toMatchObject({ replaying: false, clip: null });
    expect(director.dropAutoReplay()).toBe(false);
  });

  it("leaves a replay the viewer asked for alone", () => {
    const { director } = afterBigPlay();
    director.dropAutoReplay();
    director.startReplay();
    expect(director.dropAutoReplay()).toBe(false);
    expect(director.snapshot().clip?.kind).toBe("manual");
  });

  it.each(["fast", "instant"] as const)("stops when the speed changes to %s", (pacing) => {
    const { director } = afterBigPlay();
    bring(director);
    director.setPacing(pacing);
    expect(director.snapshot()).toMatchObject({ replaying: false, replayComing: false });
  });

  it("ends when the game is paused, even halfway through its wipe", () => {
    const { director } = afterBigPlay();
    director.setPaused(true);
    expect(director.snapshot()).toMatchObject({ replaying: false, replayComing: false });
  });

  it("is all that a skip ends: the play waiting behind it is still shown", () => {
    const { director, next } = afterBigPlay();
    bring(director);
    director.enqueue([next]);
    director.skip();
    director.advance(0.05);
    expect(director.frame()?.script.event).toBe(next);
    expect(director.snapshot().settled).toBe(false);
  });

  it("is skipped by a skip, and does not silence the announcers", () => {
    const onFlush = vi.fn();
    const { director } = afterBigPlay({ onFlush });
    bring(director);
    expect(onFlush).not.toHaveBeenCalled();
    director.skip();
    expect(director.snapshot().replaying).toBe(false);
  });

  it("never holds back or reorders an outcome over a whole game", () => {
    const seen: number[] = [];
    const director = new Director("realistic", {
      onOver: (script) => replaysFor(script, LIKE_TV),
    });
    director.subscribe(() => {
      const { revealedSeq } = director.snapshot();
      if (seen[seen.length - 1] !== revealedSeq) seen.push(revealedSeq);
    });
    let next = 0;
    while (next < events.length || !director.snapshot().settled) {
      if (director.snapshot().settled) director.enqueue([events[next++]]);
      director.advance(0.25);
    }
    expect(seen.filter((seq) => seq > 0)).toEqual(events.map(({ seq }) => seq));
  });
});
