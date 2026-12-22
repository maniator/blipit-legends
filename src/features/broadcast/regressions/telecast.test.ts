import { groundHeight } from "@feat/broadcast/field/ground";
import { distanceToWall } from "@feat/broadcast/renderer/ballpark/layout";
import { CameraRig } from "@feat/broadcast/renderer/cameras/CameraRig";
import { sampleActor, toWorld } from "@feat/broadcast/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/types";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame } from "./games.testHelper";

/**
 * Whether the picture is put together like a baseball telecast. The numbers come from
 * docs/broadcast/directing.md.
 */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const SCREENS = [
  ["upright", 0.46],
  ["wide", 1.78],
] as const;

/** Metres from the stands to the cameras in the wells and behind the backstop. */
const AT_THE_WALL = 2;

const lengths = ({ shots, duration }: PlayScript): number[] =>
  shots.map(({ t }, i) => Math.min(shots[i + 1]?.t ?? duration, duration) - t);
const median = (values: number[]): number => values.sort((a, b) => a - b)[values.length >> 1];

describe.each([11, 42])("the telecast of game %s", (seed) => {
  let game: PlayScript[];
  let pitches: PlayScript[];
  beforeAll(() => {
    game = filmGame(seed);
    pitches = game.filter(({ event }) => event.kind === "pitch");
  });

  it("holds its pictures: about half a dozen seconds, not a cut every three", () => {
    const all = game.flatMap(lengths);
    expect(median(all)).toBeGreaterThan(4.5);
    expect(all.length / game.length).toBeLessThan(4.2);
    expect(all.filter((seconds) => seconds < 1).length / all.length).toBeLessThan(0.02);
  });

  it("shows every pitch from center field, whatever comes next", () => {
    const elsewhere = pitches.filter((script) => {
      const release = script.cues.find((cue) => cue.kind === "booth" && cue.beat === "windup")?.t;
      if (release === undefined) return false;
      const onAir = script.shots.filter(({ t }) => t <= release).pop();
      return onAir?.kind !== "center_field";
    });
    expect(elsewhere.map(({ event }) => event.seq)).toEqual([]);
  });

  it("never shows the crowd twice in a row", () => {
    const twice = game.filter(({ shots }) =>
      shots.some(({ kind }, i) => kind === "crowd" && shots[i + 1]?.kind === "crowd"),
    );
    expect(twice.map(({ event }) => event.seq)).toEqual([]);
  });

  it.each(SCREENS)("films from outside the field, by hand (%s)", async (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const onTheGrass: string[] = [];
    const frozen: string[] = [];
    for (const script of game.slice(0, 120)) {
      await takeTurn();
      const seconds = lengths(script);
      script.shots.forEach((shot, i) => {
        if (seconds[i] < 1.5 || ["scoreboard", "skyline"].includes(shot.kind)) return;
        const rig = new CameraRig(camera);
        const views = [0.3, 0.6, 0.9, 1.2].map((after) => {
          rig.update({ script, time: shot.t + after, replaying: false }, "auto", 0.3);
          return [camera.quaternion.x, camera.quaternion.y, camera.quaternion.z].join();
        });
        const { x, y, z } = camera.position;
        const name = `${shot.kind} ${script.event.seq}`;
        // In the air above the seats counts too: that is a deck, or a crane.
        if (distanceToWall(x, z) > AT_THE_WALL && y < 7) onTheGrass.push(name);
        if (new Set(views).size < views.length) frozen.push(name);
      });
    }
    expect(onTheGrass).toEqual([]);
    expect(frozen).toEqual([]);
  });

  it.each(SCREENS)("cuts nobody's head off in a close-up (%s)", async (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const cut: string[] = [];
    let looks = 0;
    for (const script of game.slice(0, 120)) {
      await takeTurn();
      const seconds = lengths(script);
      script.shots.forEach((shot, i) => {
        const subject = script.actors.find(({ role }) => role === shot.subject);
        if (!subject || !shot.kind.match(/_close|profile/) || seconds[i] < 2) return;
        const rig = new CameraRig(camera);
        for (const after of [0.5, seconds[i] - 0.3]) {
          const time = shot.t + after;
          rig.update({ script, time, replaying: false }, "auto", 0.3);
          camera.updateMatrixWorld();
          const { root, scale, pose } = sampleActor(subject, time);
          const [x, y, z] = toWorld(root, scale, pose.pelvis);
          // Bent over, the head is lower than this.
          if (y - groundHeight(x, z) < 0.88) continue;
          looks++;
          if (new Vector3(x, y + 0.86 * scale, z).project(camera).y > 1)
            cut.push(`${shot.kind} ${shot.subject} ${script.event.seq} at ${time.toFixed(1)}`);
        }
      });
    }
    expect(looks).toBeGreaterThan(80);
    expect(cut).toEqual([]);
  });
});
