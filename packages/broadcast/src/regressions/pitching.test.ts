import { groundHeight } from "@blipit/scene3d/field/ground";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { handPoint, sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { BallSegment } from "@blipit/scene3d/timeline/types";
import { expect, it } from "vitest";

import { degreesBetween, filmGame, label } from "./games.testHelper";

/**
 * Reported: the pitcher is throwing to second instead of home. The ball went to the plate while
 * the body went the other way, so the body itself is measured here, not only its planned heading.
 */
const MOST_TURNED = 45;

type Flight = Extract<BallSegment, { kind: "flight" }>;

it("throws every pitch of a game with the chest to the plate, out of the hand", () => {
  const problems: string[] = [];
  let pitches = 0;
  for (const script of filmGame(42)) {
    const pitcher = script.actors.find((a) => a.role === "P");
    const pitch = script.ball.find((seg, i): seg is Flight => {
      const before = script.ball[i - 1];
      const thrown = seg.kind === "flight" && before?.kind === "held" && before.by === "P";
      return thrown && seg.t1 - seg.t0 < 0.8 && seg.to[2] > -1;
    });
    if (!pitcher || !pitch) continue;
    pitches++;
    const { root, pose } = sampleActor(pitcher, pitch.t0);
    const chest = root.yaw + pose.pelvisRot[0];
    const target = Math.atan2(pitch.to[0] - root.at[0], pitch.to[2] - root.at[1]);
    const turned = Math.abs(degreesBetween(chest, target));
    if (turned > MOST_TURNED)
      problems.push(`${label(script, "P", pitch.t0)}: chest ${turned.toFixed(0)}° off`);
    const hand = handPoint(pitcher, pitch.t0, "throwing");
    const gap = Math.hypot(...hand.map((v, axis) => v - pitch.from[axis]));
    if (gap > 0.05) problems.push(`${label(script, "P", pitch.t0)}: ball ${gap.toFixed(2)} m away`);
  }
  expect(pitches).toBeGreaterThan(150);
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);

/** The mound falls away in front of the rubber, and the delivery ends on that slope. */
it("a pitcher lands on the dirt, not above it", () => {
  const above: string[] = [];
  let landings = 0;
  for (const script of filmGame(42)) {
    const track = script.actors.find(({ role }) => role === "P")!;
    for (const { motion, offset, t0, t1 } of track.segments) {
      if (!/^pitch_(windup|stretch)$/.test(motion) || t1 > script.duration) continue;
      // Some break off the follow-through to run after a batted ball, before that foot is down.
      if (offset + t1 - t0 < getMotionInfo(motion).duration - 0.05) continue;
      landings++;
      const { root, scale, pose } = sampleActor(track, t1 - 0.02);
      const soles = (["l", "r"] as const).map((s) => toWorld(root, scale, solePoint(pose, s)));
      const gaps = soles.map(([x, y, z]) => y - groundHeight(x, z));
      if (Math.max(...gaps.map(Math.abs)) > 0.045) above.push(label(script, motion, t1));
    }
  }
  expect(landings).toBeGreaterThan(100);
  expect(above).toEqual([]);
}, 300_000);

it("a catcher finishes the signs before the mitt goes up", () => {
  const cut: string[] = [];
  let signs = 0;
  for (const seed of [42, 7])
    for (const script of filmGame(seed)) {
      const { segments } = script.actors.find(({ role }) => role === "C")!;
      for (const { motion, params, t0, t1 } of segments) {
        if (motion !== "catcher_signs") continue;
        signs++;
        if (t1 - t0 < getMotionInfo(motion, params).duration - 0.01)
          cut.push(label(script, "C", t0));
      }
    }
  expect(signs).toBeGreaterThan(20);
  expect(cut).toEqual([]);
}, 300_000);
