import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { handPoint, sampleActor, toLocal, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { isSlide, slidesWith } from "@feat/broadcast/timeline/baserunning";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { distance, filmUntil, label } from "./games.testHelper";

interface Tag {
  where: string;
  safe: boolean;
  /** Metres between glove and ball as the throw arrives, and how high that is. */
  missed: number;
  height: number;
  /** Seconds from catch to tag, and from the runner reaching the bag to the tag. */
  sweep: number;
  late: number;
  /** Metres between the glove and the foot or hand the runner reaches with, at the tag. */
  apart: number;
  /** How far in front of their own hips the fielder tags, metres; behind the back is negative. */
  ahead: number;
  /** Seconds the catcher holds the ball. */
  exchange: number;
}

const doing = (script: PlayScript, motion: MotionName): ActorTrack =>
  script.actors.find(({ segments }) => segments.some((s) => s.motion === motion))!;

/** Whoever goes into the bag on the ground, and how. */
const sliding = ({ actors }: PlayScript) => {
  for (const runner of actors)
    for (const { motion, params } of runner.segments)
      if (isSlide(motion)) return { runner, slide: motion, side: params.side };
  throw new Error("Nobody slides");
};

/** When a marker of a motion comes round for someone. */
const markerAt = (track: ActorTrack, motion: MotionName, marker: "catch" | "touch"): number => {
  const { t0, offset } = track.segments.find((s) => s.motion === motion)!;
  return t0 - offset + getMotionInfo(motion).markers[marker]!;
};

const measure = (script: PlayScript): Tag => {
  const fielder = doing(script, "field_tag");
  const { runner, slide, side } = sliding(script);
  const tagged = markerAt(fielder, "field_tag", "touch");
  const thrown = script.ball.filter((b) => b.kind === "flight").pop()!;
  const received = script.ball
    .filter((b) => b.kind === "held" && b.by === "C" && b.hand === "glove")
    .pop()!;
  const { root, scale, pose } = sampleActor(runner, tagged);
  const tagger = sampleActor(fielder, tagged);
  const glove = toLocal(tagger.root, tagger.scale, handPoint(fielder, tagged, "glove"));
  return {
    where: label(script, fielder.role, tagged),
    safe: script.event.kind === "steal" && script.event.success,
    missed: distance(handPoint(fielder, thrown.t1, "glove"), thrown.to),
    height: thrown.to[1],
    sweep: tagged - thrown.t1,
    late: tagged - markerAt(runner, slide, "touch"),
    apart: distance(
      handPoint(fielder, tagged, "glove"),
      toWorld(root, scale, pose[slidesWith(slide, side)]),
    ),
    ahead: glove[2] - tagger.pose.pelvis[2],
    exchange: thrown.t0 - received.t0,
  };
};

const tags: Tag[] = [];
beforeAll(async () => {
  const film = async (seed: number, wanted: (event: PlayEvent) => boolean, count: number) => {
    for (const script of await filmUntil(seed, { wanted, count }))
      if (script.event.kind === "steal") tags.push(measure(script));
  };
  await film(3, ({ kind }) => kind === "steal", 16);
  for (const success of [true, false])
    if (!tags.some(({ safe }) => safe === success))
      await film(42, (event) => event.kind === "steal" && event.success === success, 1);
}, 300_000);

const those = (wrong: (tag: Tag) => boolean): Tag[] => tags.filter(wrong);

/** Reported by a look at the ballpark: the ball flew past behind the fielder's raised glove. */
it("the throw on a steal reaches a low glove before the tag", () => {
  expect(tags.length).toBeGreaterThan(15);
  expect(those(({ missed, height }) => missed > 0.05 || height > 1.3)).toEqual([]);
  expect(those(({ sweep }) => sweep < 0.15 || sweep > 0.4)).toEqual([]);
  expect(those(({ apart }) => apart > 0.2)).toEqual([]);
});

it("the fielder tags in front, not behind their back", () => {
  expect(those(({ ahead }) => ahead < 0.15)).toEqual([]);
});

it("a stealing runner beats the tag when safe and not when out", () => {
  expect(new Set(tags.map(({ safe }) => safe)).size).toBe(2);
  expect(those(({ safe, late }) => (safe ? late < 0.1 : late > 0))).toEqual([]);
});

it("the catcher does not hold on to the ball while a runner steals", () => {
  expect(those(({ exchange }) => exchange > 1.7)).toEqual([]);
});
