import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import { GRIP, handPoint } from "@blipit/scene3d/motion/skeleton";
import { BallView, freedomOf } from "@blipit/scene3d/renderer/scene/BallView";
import { sampleActor, sampleBall, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Mesh } from "three";
import { PerspectiveCamera, Scene } from "three";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { distance, filmGame, jointsOf, label } from "./games.testHelper";

/** Thickness of the bat at the barrel, as a radius. */
const BARREL = 0.031;

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(42);
}, 300_000);

/** The middle of the bat, from the bottom hand to near its end. */
const batLine = (batter: ActorTrack, t: number): Vec3[] => {
  const { root, scale, pose } = sampleActor(batter, t);
  if (!pose.batDir) return [];
  const length = Math.hypot(...pose.batDir);
  const [x, y, z] = pose.batDir.map((v) => v / length);
  // The wrists as drawn: an arm that is too short leaves the bat short of where it was planned.
  const { hand_l, hand_r } = jointsOf(pose);
  const left = handPoint("l", { wrist: hand_l, dir: pose.handDirL, palm: pose.palmL }, GRIP);
  const right = handPoint("r", { wrist: hand_r, dir: pose.handDirR, palm: pose.palmR }, GRIP);
  const up = (p: Vec3) => p[0] * x + p[1] * y + p[2] * z;
  const [gx, gy, gz] = up(left) < up(right) ? left : right;
  return Array.from({ length: 79 }, (_, i) => i / 100).map((k) =>
    toWorld(root, scale, [gx + x * k, gy + y * k, gz + z * k]),
  );
};

/** Reported: the ball clips through things off the bat. */
it("the ball meets the outside of the bat and leaves it", async () => {
  const inside: string[] = [];
  const apart: string[] = [];
  let hits = 0;
  for (const script of game) {
    const { event } = script;
    // A pitch in the dirt takes a second flight past a bat that missed it.
    if (event.kind === "pitch" && event.outcome === "swinging_strike") continue;
    const batter = script.actors.find(({ role }) => role === "batter");
    const swing = batter?.segments.find(({ motion }) => /^bat_(swing|bunt)$/.test(motion));
    const struck = script.ball.find(
      (s, i) =>
        s.kind === "flight" && script.ball[i - 1]?.kind === "flight" && Math.abs(s.from[2]) < 1,
    );
    if (!batter || !swing || !struck) continue;
    await takeTurn();
    hits++;
    const gap = (t: number) =>
      Math.min(...batLine(batter, t).map((p) => distance(p, sampleBall(script, t)!)));
    const touching = BARREL + BALL_RADIUS;
    if (gap(struck.t0) > touching + 0.02) apart.push(label(script, "bat", struck.t0));
    let sunk = 0;
    for (let t = struck.t0 - 0.1; t < struck.t0 + 0.2; t += 1 / 240)
      if (gap(t) < touching - 0.02) sunk++;
    // Less than one picture of a 60 Hz screen cannot be seen.
    if (sunk / 240 >= 1 / 60) inside.push(label(script, swing.motion, struck.t0));
  }
  expect(hits).toBeGreaterThan(50);
  expect(apart.length, apart.join()).toBeLessThan(2);
  // On a few hits in a hundred the ball may dip into the bat for a single picture.
  expect(inside.length / hits, inside.join()).toBeLessThan(0.05);
}, 300_000);

/** Reported: in the glove and on the ground. Far away the ball is drawn larger than it is. */
it("the ball is drawn at its true size in a hand and never sinks into the ground", async () => {
  const scene = new Scene();
  const view = new BallView(scene);
  const ball = scene.children[0] as Mesh;
  const camera = new PerspectiveCamera(30, 0.5);
  camera.position.set(0, 20, 60);
  const wrong: string[] = [];
  let largest = 0;
  for (const script of game) {
    await takeTurn();
    for (let t = 0; t < script.duration; t += 1 / 30) {
      view.update(sampleBall(script, t), { ball: script.ball, time: t }, camera);
      const at = sampleBall(script, t);
      if (!at) continue;
      largest = Math.max(largest, ball.scale.x);
      const low = ball.position.y - BALL_RADIUS * ball.scale.x - groundHeight(at[0], at[2]);
      if (low < -0.001) wrong.push(`${label(script, "ground", t)} ${low}`);
    }
    script.ball.forEach((segment, i) => {
      if (segment.kind !== "held" || script.ball[i - 1]?.kind !== "flight") return;
      const t = segment.t0 - 0.005;
      if (freedomOf(script, t, sampleBall(script, t)!) > 0) wrong.push(label(script, "catch", t));
    });
  }
  view.dispose();
  expect(largest).toBeGreaterThan(2);
  expect(wrong).toEqual([]);
}, 300_000);
