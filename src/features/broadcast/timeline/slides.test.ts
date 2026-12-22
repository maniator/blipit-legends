import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import { legBends, momentOf } from "@feat/broadcast/motion/testProbe";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { chooseSlide, isSlide, slidesWith } from "./baserunning";
import { buildPlayScript } from "./buildScript";
import { cosmeticFor } from "./cosmetic";
import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import { sampleActor, toWorld } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const SLIDES = ["slide_feet", "slide_popup", "slide_hook", "slide_head"] as const;
const near = (a: GroundPoint, b: GroundPoint): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe.each(SLIDES)("%s", (slide) => {
  const { duration, markers } = getMotionInfo(slide);
  const moments = Array.from({ length: Math.floor(duration * 60) }, (_, i) =>
    momentOf(slide, i / 60, { side: "R" }),
  );

  it("stays on the dirt, not under it", () => {
    for (const { t, joints } of moments)
      for (const joint of ["calf_l", "calf_r", "hand_l", "hand_r", "pelvis"] as const)
        expect(joints[joint][1], `${joint} at ${t.toFixed(2)}`).toBeGreaterThan(0.035);
  });

  it("bends no leg further than a leg goes", () => {
    for (const { t, pose } of moments)
      for (const side of ["l", "r"] as const) {
        const { knee, hipSpread } = legBends(pose, side);
        expect(knee, `knee at ${t.toFixed(2)}`).toBeLessThan(155);
        expect(Math.abs(hipSpread), `hip at ${t.toFixed(2)}`).toBeLessThan(65);
      }
  });

  it("is down before it gets to the bag", () => {
    expect(momentOf(slide, markers.touch!, { side: "R" }).pose.pelvis[1]).toBeLessThan(0.25);
  });
});

describe("which slide", () => {
  const picked = (to: Bag, against: "steal" | "throw" | "force", hooks = true) =>
    new Set(
      Array.from({ length: 200 }, (_, i) =>
        chooseSlide({ to, against, hooks }, cosmeticFor(`${i}`)),
      ),
    );

  it("depends on the play", () => {
    expect(picked(1, "force")).toEqual(new Set(["slide_feet", "slide_popup"]));
    expect(picked(1, "steal")).toEqual(new Set(["slide_head", "slide_hook", "slide_feet"]));
    expect(picked(2, "throw")).toEqual(new Set(SLIDES));
    expect(picked(3, "throw")).toEqual(new Set(["slide_head", "slide_hook", "slide_feet"]));
  });

  it("is a hook only on the side away from the tag", () => {
    for (const against of ["steal", "throw"] as const)
      for (const to of [1, 2, 3] as const)
        expect(picked(to, against, false)).not.toContain("slide_hook");
  });
});

it("every slide of a few games gets a foot or a hand to its bag on time", async () => {
  const seen = new Set<string>();
  for (const seed of [42, 3, 7]) {
    let stage: Stage | null = null;
    for (const event of playGame(seed).events) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      for (const track of script.actors)
        for (const { motion, t0, offset, params } of track.segments) {
          if (!isSlide(motion) || !/^(batter|runner_)/.test(track.role)) continue;
          seen.add(motion);
          const { pose, root, scale } = sampleActor(
            track,
            t0 - offset + getMotionInfo(motion).markers.touch!,
          );
          const [x, , z] = toWorld(root, scale, pose[slidesWith(motion, params.side)]);
          const away = Math.min(...([1, 2, 3] as const).map((bag) => near([x, z], bagSpot(bag))));
          expect(away, `#${event.seq} ${track.role} ${motion}`).toBeLessThan(0.42);
        }
    }
  }
  expect(seen.size).toBeGreaterThan(2);
}, 60_000);
