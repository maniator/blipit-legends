import { handPoint, sampleActor } from "@feat/broadcast/timeline/sampling";
import type { BallSegment } from "@feat/broadcast/timeline/types";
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
}, 60_000);
