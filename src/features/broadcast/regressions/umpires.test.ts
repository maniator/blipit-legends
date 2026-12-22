import { distance as metresBetween, UMPIRE_SPOTS } from "@feat/broadcast/field/geometry";
import type { MotionName } from "@feat/broadcast/motion/types";
import { CameraRig } from "@feat/broadcast/renderer/cameras/CameraRig";
import { sampleActor, sampleRoot, toWorld } from "@feat/broadcast/timeline/sampling";
import type { ActorTrack, PlayScript, UmpireCall } from "@feat/broadcast/timeline/types";
import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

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
const TALL = 0.15;
const LONG = 0.8;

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
    "keeps every out and safe that is heard in a %s picture",
    async (_, aspect) => {
      const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
      const missed: string[] = [];
      for (const script of game) {
        await takeTurn();
        for (const { t: called, call, by } of callsIn(script)) {
          if ((call !== "out" && call !== "safe") || !by) continue;
          const rig = new CameraRig(camera);
          let seconds = 0;
          for (let t = called - 1.5; t < Math.min(script.duration, called + 1.1); t += FRAME) {
            rig.update({ script, time: t, replaying: false }, "auto", FRAME);
            camera.updateMatrixWorld();
            const { root, scale } = sampleActor(by, t);
            const [feet, chest, cap] = [0, 1.3, 1.8].map((y) =>
              new Vector3(...toWorld(root, scale, [0, y, 0])).project(camera),
            );
            const inside = Math.abs(chest.x) < 0.95 && Math.abs(chest.y) < 0.95 && chest.z < 1;
            if (t >= called && inside && (cap.y - feet.y) / 2 > TALL) seconds += FRAME;
          }
          if (seconds < LONG)
            missed.push(`${label(script, call, called)}: ${seconds.toFixed(1)} s`);
        }
      }
      expect(missed).toEqual([]);
    },
    60_000,
  );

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

it("points fair on balls down the line that stay in, without a word", () => {
  const pointed = [1, 2, 3].flatMap((seed) =>
    filmGame(seed).filter((script) =>
      umpires(script).some(({ segments }) => segments.some((s) => s.motion === "umpire_fair")),
    ),
  );
  expect(pointed.length).toBeGreaterThan(0);
  for (const { event, hit } of pointed) {
    expect(event.kind === "pitch" && event.outcome).toBe("in_play");
    expect(["left", "right"]).toContain(hit?.toward);
  }
}, 60_000);
