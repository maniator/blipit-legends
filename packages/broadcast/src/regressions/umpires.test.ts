import type { Vec3 } from "@blipit/scene3d/field/geometry";
import {
  distance as metresBetween,
  FIRST,
  HOME,
  SECOND,
  THIRD,
  UMPIRE_SPOTS,
} from "@blipit/scene3d/field/geometry";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack, UmpireCall } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, describe, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, label, segmentAt } from "./games.testHelper";

/**
 * Reported: "I hear he's out, but I don't see hand motions for out or safe". The signals were
 * there, but on about two calls in three the umpire was not in the picture.
 */

const FRAME = 1 / 20;
const SIGNALS: Partial<Record<UmpireCall, MotionName>> = {
  strike: "umpire_strike",
  strikeout: "umpire_strikeout",
  foul: "umpire_foul",
  out: "umpire_out",
  safe: "umpire_safe",
};
/** Share of the picture's height an umpire at a base has to fill, and for how many seconds. */
const TALL = 0.1;
const LONG = 0.7;

const up = (point: Vec3, camera: PerspectiveCamera): number =>
  new Vector3(...point).project(camera).y;

const bagOf = ({ role }: ActorTrack) =>
  ({ ump_first: FIRST, ump_second: SECOND, ump_third: THIRD })[role as string] ?? HOME;

const umpires = ({ actors }: PlayScript): ActorTrack[] =>
  actors.filter(({ role }) => role.startsWith("ump_"));

const callsIn = (script: PlayScript) =>
  script.cues.flatMap((cue) => {
    const signal = cue.kind === "umpire" ? SIGNALS[cue.call] : undefined;
    if (cue.kind !== "umpire" || !signal) return [];
    const by = umpires(script).find((track) => segmentAt(track, cue.t).motion === signal);
    return [{ t: cue.t, call: cue.call, by }];
  });

describe.each(["realistic", "brisk", "fast"] as const)("umpires at %s speed", (pacing) => {
  const game = filmGame(2, pacing);

  it("gives a signal with every call that is heard, except for a ball", () => {
    const calls = game.flatMap((script) =>
      callsIn(script).map((call) => ({ ...call, where: label(script, call.call, call.t) })),
    );
    expect(new Set(calls.map(({ call }) => call))).toEqual(new Set(Object.keys(SIGNALS)));
    expect(calls.filter(({ by }) => !by).map(({ where }) => where)).toEqual([]);
  });

  it.each([
    ["wide", 1.78],
    ["upright", 0.46],
  ])(
    "keeps every call that is heard, and the play it is about, in a %s picture",
    async (_, aspect) => {
      const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
      const inside = (point: Vec3): boolean => {
        const { x, y, z } = new Vector3(...point).project(camera);
        return Math.abs(x) < 0.97 && Math.abs(y) < 0.97 && z < 1;
      };
      const missed: string[] = [];
      for (const script of game) {
        await takeTurn();
        for (const { t: called, call, by } of callsIn(script)) {
          if (!by || (call !== "out" && call !== "safe" && call !== "foul")) continue;
          const rig = new CameraRig(camera);
          const bag = call === "foul" ? null : bagOf(by);
          // At the plate that includes whoever takes the throw and the runner coming in.
          const people =
            by.role === "ump_plate" && bag
              ? script.actors.filter(
                  (track) =>
                    !track.role.startsWith("ump_") &&
                    track.visible[1] > called &&
                    metresBetween(sampleRoot(track, called - 0.4).at, bag) < 2.2,
                )
              : [];
          const seen = people.map(() => 0);
          let seconds = 0;
          let play = 0;
          for (let t = called - 1.5; t < Math.min(script.duration, called + 1.1); t += FRAME) {
            rig.update({ script, time: t, replaying: false }, "auto", FRAME);
            camera.updateMatrixWorld();
            const { root, scale } = sampleActor(by, t);
            const [feet, chest, cap] = [0, 1.3, 1.8].map((y) => toWorld(root, scale, [0, y, 0]));
            const height = (up(cap, camera) - up(feet, camera)) / 2;
            if (t >= called && inside(chest) && height > TALL) seconds += FRAME;
            if (bag && t > called - 0.3 && t < called + 0.5 && inside([bag[0], 0.1, bag[1]]))
              play += FRAME;
            if (t > called - 0.8 && t < called)
              people.forEach((track, i) => {
                const { root: body, scale: size } = sampleActor(track, t);
                if (inside(toWorld(body, size, [0, 1, 0]))) seen[i] += FRAME;
              });
          }
          const where = label(script, call, called);
          if (seconds < LONG) missed.push(`${where}: umpire for ${seconds.toFixed(1)} s`);
          if (bag && play < 0.7) missed.push(`${where}: bag for ${play.toFixed(1)} s`);
          people.forEach(({ role }, i) => {
            if (seen[i] < 0.6) missed.push(`${where}: ${role} for ${seen[i].toFixed(1)} s`);
          });
        }
      }
      expect(missed).toEqual([]);
    },
    60_000,
  );

  it("does not cut twice in a hurry on the way to a call", () => {
    const hurried: string[] = [];
    for (const script of game) {
      const called = callsIn(script).find(({ call }) => call === "out" || call === "safe");
      const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"));
      if (!called || !contact) continue;
      const shots = script.shots.filter(({ t }) => t > contact.t + 0.5 && t < called.t);
      shots.slice(1).forEach(({ t }, i) => {
        const seconds = t - shots[i].t;
        if (seconds < 1.2)
          hurried.push(`${label(script, shots[i].kind, t)}: ${seconds.toFixed(1)} s`);
      });
    }
    expect(hurried).toEqual([]);
  });

  it("calls a play from beside the bag", () => {
    for (const script of game)
      for (const { t, call, by } of callsIn(script)) {
        if (call !== "out" && call !== "safe") continue;
        const post = UMPIRE_SPOTS[by!.role.slice(4) as keyof typeof UMPIRE_SPOTS];
        expect(metresBetween(sampleRoot(by!, t).at, post), label(script, call, t)).toBeGreaterThan(
          1,
        );
      }
  });

  it("never lets an umpire jump from one play to the next, or sprint", () => {
    const wrong: string[] = [];
    game.forEach((script, i) => {
      for (const track of umpires(script)) {
        const before = game[i - 1]?.actors.find(({ role }) => role === track.role);
        if (before && pacing === "realistic") {
          const jump = metresBetween(
            sampleRoot(before, game[i - 1].duration).at,
            sampleRoot(track, 0).at,
          );
          if (jump > 0.05) wrong.push(`${label(script, track.role, 0)}: ${jump.toFixed(1)} m`);
        }
        for (let t = FRAME; t < script.duration; t += FRAME) {
          const speed =
            metresBetween(sampleRoot(track, t).at, sampleRoot(track, t - FRAME).at) / FRAME;
          if (speed > 7) wrong.push(`${label(script, track.role, t)}: ${speed.toFixed(1)} m/s`);
        }
      }
    });
    expect(wrong.slice(0, 10)).toEqual([]);
  });
});

describe("over several games", () => {
  let scripts: PlayScript[];
  beforeAll(() => {
    scripts = [1, 2, 3].flatMap((seed) => filmGame(seed));
  }, 300_000);

  it("points fair on balls down the line, but only once they are down", () => {
    const pointed = scripts.flatMap((script) =>
      umpires(script).flatMap(({ segments }) =>
        segments.filter((s) => s.motion === "umpire_fair").map((s) => ({ script, from: s.t0 })),
      ),
    );
    expect(pointed.length).toBeGreaterThan(0);
    for (const { script, from } of pointed) {
      const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"))!.t;
      const down = script.ball.find((leg) => leg.t0 >= contact - 1e-6)!.t1;
      expect(["left", "right"]).toContain(script.hit?.toward);
      expect(from + 0.5, label(script, "fair", from)).toBeGreaterThan(down);
    }
  });

  it("has no runner standing inside a base umpire while a play is on", () => {
    const crowded: string[] = [];
    for (const script of scripts) {
      const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"))?.t;
      if (contact === undefined) continue;
      const runners = script.actors.filter(({ role }) => /^(batter|runner_)/.test(role));
      for (const umpire of umpires(script).filter(({ role }) => role !== "ump_plate"))
        for (const runner of runners) {
          let together = 0;
          for (let t = contact; t < Math.min(script.duration, runner.visible[1]); t += 0.1)
            if (metresBetween(sampleRoot(umpire, t).at, sampleRoot(runner, t).at) < 0.7)
              together += 0.1;
          if (together > 0.35)
            crowded.push(
              `${label(script, runner.role, contact)} in ${umpire.role}: ${together.toFixed(1)} s`,
            );
        }
    }
    expect(crowded).toEqual([]);
  });
});
