import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { getMotionExit, getMotionInfo } from "@blipit/scene3d/motion";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { legBends, momentOf } from "@blipit/scene3d/motion/testProbe";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import { sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import {
  chooseSlide,
  isSlide,
  runBases,
  slidesAgainst,
  slidesWith,
  slideVariety,
} from "./baserunning";
import { buildPlayScript } from "./buildScript";
import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

type Pacing = "realistic" | "brisk" | "fast";
type SlideName = (typeof SLIDES)[number];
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

  // Reported by Naftali on 2026-12-22: "their feet broke". The feet kept the ground's angle in the
  // air, so they stuck out at right angles in the dive and lay twisted under the runner in the rest.
  it("turns no foot further than an ankle goes", () => {
    for (const { t, pose } of moments)
      for (const side of ["l", "r"] as const) {
        const { ankle, footTwist, footTilt } = legBends(pose, side);
        const at = `${side} foot at ${t.toFixed(2)}`;
        expect(ankle, `${at}, up`).toBeLessThan(40);
        expect(ankle, `${at}, pointed`).toBeGreaterThan(-55);
        expect(Math.abs(footTwist), `${at}, turned`).toBeLessThan(35);
        expect(Math.abs(footTilt), `${at}, on its side`).toBeLessThan(35);
      }
  });

  it("keeps its shoes out of the ground", () => {
    for (const { t, pose } of moments)
      for (const side of ["l", "r"] as const)
        expect(solePoint(pose, side)[1], `${side} at ${t.toFixed(2)}`).toBeGreaterThan(-0.015);
  });

  it("is down before it gets to the bag", () => {
    expect(momentOf(slide, markers.touch!, { side: "R" }).pose.pelvis[1]).toBeLessThan(0.25);
  });
});

const picked = (to: Bag, against: "steal" | "throw" | "force", hooks = true) =>
  new Set(
    Array.from({ length: 200 }, (_, i) => chooseSlide({ to, against, hooks }, cosmeticFor(`${i}`))),
  );

describe("which slide", () => {
  it("depends on the play", () => {
    expect(picked(1, "force")).toEqual(new Set(["slide_feet"]));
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

describe("a slide in a run", () => {
  const slideAt = (side: "L" | "R", roll: number) => {
    const draft = new ScriptDraft(makeMatchupState());
    const batter = draft.add({
      role: "batter",
      team: 0,
      playerId: "p",
      at: [0, 0],
      yaw: 0,
      idle: "stand",
      side,
      equipment: { glove: "none", head: "helmet" },
    });
    const vary = { ...cosmeticFor("x"), next: () => roll };
    const slide = { against: "throw", vary } as const;
    runBases(draft, "batter", {
      from: "batter",
      to: 1,
      start: 1,
      arrive: 9.5,
      finish: "slide",
      slide,
    });
    return batter.track.segments.find(({ motion }) => isSlide(motion))!;
  };

  it("touches the bag exactly when the runner is due", () => {
    for (const roll of [0.1, 0.5, 0.7, 0.9]) {
      const { motion, t0, offset } = slideAt("R", roll);
      expect(t0 - offset + getMotionInfo(motion).markers.touch!).toBeCloseTo(9.5, 6);
    }
  });

  it("is never a hook for someone who does everything the other way round", () => {
    expect(slideAt("R", 0.7).motion).toBe("slide_hook");
    expect(slideAt("L", 0.7).motion).toBe("slide_feet");
  });
});

it("a catch out of the way moves the arm, not the catcher", () => {
  const usual = getMotionExit("catcher_receive", { side: "R" });
  expect(getMotionExit("catcher_receive", { side: "R", target: [0.8, 0.4, 0.9] })).toEqual(usual);
});

describe("what a runner is up against", () => {
  it("is a force only with every base behind them taken", () => {
    expect(slidesAgainst({ from: 0, to: 1 }, [1, 0, 0])).toBe("force");
    expect(slidesAgainst({ from: 1, to: 2 }, [1, 1, 0])).toBe("force");
    expect(slidesAgainst({ from: 1, to: 2 }, [0, 1, 0])).toBe("throw");
    expect(slidesAgainst({ from: 0, to: 2 }, [1, 0, 0])).toBe("throw");
    expect(slidesAgainst({ from: 2, to: 3 }, [1, 0, 1])).toBe("throw");
    expect(slidesAgainst({ from: "batter", to: 1 }, [0, 0, 0])).toBe("throw");
  });
});

interface Seen {
  id: string;
  slide: SlideName;
  touch: number;
  script: PlayScript;
  track: ActorTrack;
  event: PlayEvent;
}

const slidesOf = async (seed: number, pacing: Pacing): Promise<Seen[]> => {
  const seen: Seen[] = [];
  let stage: Stage | null = null;
  for (const event of playGame(seed).events) {
    await takeTurn();
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    for (const track of script.actors)
      for (const { motion, t0, offset } of track.segments)
        if (isSlide(motion) && /^(batter|runner_)/.test(track.role))
          seen.push({
            id: `#${event.seq} ${track.role}`,
            slide: motion,
            touch: t0 - offset + getMotionInfo(motion).markers.touch!,
            script,
            track,
            event,
          });
  }
  return seen;
};

const limbAt = ({ track, slide }: Seen, t: number): [number, number, number] => {
  const { pose, root, scale } = sampleActor(track, t);
  const side = track.segments.find(({ motion }) => motion === slide)!.params.side;
  return toWorld(root, scale, pose[slidesWith(slide, side)]) as [number, number, number];
};
/** How far the nearer of heel and toe, or the hand, is from the bag. */
const reachesBy = (seen: Seen, t: number): number => {
  const { pose, root, scale } = sampleActor(seen.track, t);
  const { side } = seen.track.segments.find(({ motion }) => motion === seen.slide)!.params;
  const limb = slidesWith(seen.slide, side);
  const ends = [limbAt(seen, t)];
  if (limb === "footL" || limb === "footR")
    ends.push(toWorld(root, scale, solePoint(pose, limb === "footL" ? "l" : "r")) as [number, number, number]); // prettier-ignore
  return Math.min(...ends.map(offBagBy));
};

/** From the middle of a drawn bag; first and third lie wholly inside the lines. */
const DRAWN: readonly GroundPoint[] = [
  bagSpot(1),
  [bagSpot(2)[0] + 0.323, bagSpot(2)[1]],
  [0, -0.2],
];
const offBagBy = ([x, , z]: readonly number[]): number =>
  Math.min(...DRAWN.map((bag) => near([x, z], bag)));

/** A bag is a square standing on a corner: metres from its middle to its sides, and a shoe's edge. */
const HALF_BAG = 0.2286 + 0.01;
const besideBagBy = ([x, , z]: readonly number[]): number =>
  Math.min(
    ...DRAWN.map(([bx, bz]) => {
      const [dx, dz] = [x - bx, z - bz];
      return Math.max(Math.abs(dx + dz), Math.abs(dx - dz)) / Math.SQRT2;
    }),
  );

describe("slides in whole games", () => {
  let realistic: Seen[];
  /** How many of them are from the first game. */
  let first = 0;
  beforeAll(async () => {
    realistic = await slidesOf(42, "realistic");
    first = realistic.length;
    for (const seed of [3, 7]) realistic.push(...(await slidesOf(seed, "realistic")));
  }, 300_000);

  it("get a foot or a hand to the bag and keep it there through the tag and the call", () => {
    expect(new Set(realistic.map(({ slide }) => slide)).size).toBeGreaterThan(2);
    for (const seen of realistic) {
      const until = seen.event.kind === "steal" ? seen.script.revealAt - 0.15 : seen.touch + 0.5;
      for (let t = seen.touch; t < Math.min(until, seen.touch + 0.95); t += 0.05)
        expect(reachesBy(seen, t), `${seen.id} ${seen.slide} at ${t}`).toBeLessThan(0.35);
    }
  });

  it("keep the toe that hooks the bag on the bag until the call, or until the runner is up", () => {
    const hooks = realistic.filter(({ slide }) => slide === "slide_hook");
    expect(hooks.length).toBeGreaterThan(1);
    for (const { id, touch, track, script } of hooks) {
      const { side } = track.segments.find(({ motion }) => motion === "slide_hook")!.params;
      // By then the runner is up and steps off the bag; only now and then does a call take longer.
      for (let t = touch; t <= Math.min(script.revealAt, touch + 1.3); t += 0.05) {
        const { pose, root, scale } = sampleActor(track, t);
        const toe = toWorld(root, scale, solePoint(pose, side === "L" ? "r" : "l"));
        expect(besideBagBy(toe), `${id} ${(t - touch).toFixed(2)} s on`).toBeLessThan(HALF_BAG);
        expect(toe[1], `${id} ${(t - touch).toFixed(2)} s on, height`).toBeLessThan(0.11);
      }
    }
  });

  it("are tagged on whatever reached for the bag", () => {
    const steals = realistic.filter(({ event }) => event.kind === "steal");
    expect(steals.some(({ slide }) => slide === "slide_head")).toBe(true);
    for (const seen of steals) {
      const tag = seen.script.actors
        .flatMap((track) => track.segments.map((segment) => ({ track, segment })))
        .find(({ segment }) => segment.motion === "field_tag")!;
      const { t0, offset, params } = tag.segment;
      const t = t0 - offset + getMotionInfo("field_tag").markers.touch!;
      const { pose, root, scale } = sampleActor(tag.track, t);
      const glove = toWorld(root, scale, params.side === "R" ? pose.handL : pose.handR);
      const limb = limbAt(seen, t);
      const apart = Math.hypot(...glove.map((v, i) => v - limb[i]));
      expect(apart, `${seen.id} ${seen.slide}`).toBeLessThan(0.45);
    }
  });

  it("follow from what is known as the ball is hit, not from the call", () => {
    for (const { id, event, slide, track } of realistic) {
      if (event.kind !== "pitch" && event.kind !== "steal") continue;
      const from = track.role === "batter" ? "batter" : ((Number(track.role.at(-1)) - 1) as Bag);
      const { to, outAt } = event.moves.find((move) => move.from === from)!;
      const caught = event.kind === "pitch" && /fly|line_out|pop_out/.test(event.result ?? "");
      const bag =
        event.kind === "steal"
          ? (((from as Bag) + 1) as Bag)
          : ((to === "out" ? outAt : to === "home" ? 3 : to) as Bag);
      const against =
        event.kind === "steal"
          ? "steal"
          : caught
            ? "throw"
            : slidesAgainst({ from, to: bag }, event.before.baseLayout);
      const hooks = track.segments.find(({ motion }) => motion === slide)!.params.side === "R";
      expect(slide, id).toBe(chooseSlide({ to: bag, against, hooks }, slideVariety(event, from)));
    }
  });

  it("are over before the runner does anything else", () => {
    for (const { id, slide, touch, track, script } of realistic) {
      const { t1 } = track.segments.find(({ motion }) => motion === slide)!;
      const { duration, markers } = getMotionInfo(slide);
      const end = Math.min(script.duration, touch - markers.touch! + duration);
      expect(t1, id).toBeGreaterThan(end - 0.05);
    }
  });

  it("leave nobody short of the bag when the next play begins during one", () => {
    for (const { script, touch, track, id } of realistic) {
      const { at } = stageAfter(script, touch + 0.3).players.find((p) => p.role === track.role)!;
      expect(offBagBy([at[0], 0, at[1]]), id).toBeLessThan(1.4);
    }
  });

  it("are the same at every speed", async () => {
    for (const pacing of ["brisk", "fast"] as const) {
      const quick = await slidesOf(42, pacing);
      let same = 0;
      for (const seen of quick) {
        const slow = realistic.slice(0, first).find(({ id }) => id === seen.id);
        if (slow) {
          same += 1;
          expect(seen.slide, seen.id).toBe(slow.slide);
        }
      }
      expect(same).toBeGreaterThan(3);
    }
  }, 300_000);
});
