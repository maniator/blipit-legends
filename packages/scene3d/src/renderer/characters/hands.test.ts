import { Vector3 } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { BALL_RADIUS } from "../../field/geometry";
import { REST_SKELETON, sampleMotion, solvePose } from "../../motion";
import { BALL_IN_FINGERS } from "../../motion/skeleton";
import skeletonRest from "../../motion/skeletonRest.json";
import type { BodyPose } from "../../motion/types";
import type { PitchGrip } from "../../timeline/types";
import type { PartGeometry } from "./assets";
import { withCuff } from "./battingGlove";
import { loadParts } from "./bodyCheck.testHelper";
import { type Finger, FINGERS, fingersOf } from "./hands.testHelper";
import { CharacterRig } from "./rig";

/**
 * Naftali, 2026-12-22: "the hands holding the bat look unnatural with fingers all over the place",
 * and of a free hand: "Lol his fingers look broken".
 * Later: "Why does the pinky and index still look like it doesn't wrap correctly?"
 */

/** Metres: how thick a taped handle is, from its middle. */
const HANDLE = 0.0128;
const SIDES = ["l", "r"] as const;
const PITCHES = ["fastball", "sinker", "cutter", "slider", "curveball", "changeup", "splitter"] as const; // prettier-ignore

let hand: PartGeometry;
beforeAll(async () => {
  hand = (await loadParts()).get("hand")!;
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const rigWith = (grip: number): CharacterRig => {
  const rig = new CharacterRig();
  const pose: BodyPose = { ...sampleMotion("stand", 0, { side: "R" }), gripL: grip, gripR: grip };
  rig.apply(solvePose(pose, REST_SKELETON));
  rig.root.updateMatrixWorld(true);
  return rig;
};

const vector = (v: readonly number[]) => new Vector3(...(v as [number, number, number]));
/** Something fixed to a hand in the rest pose, where the rig has that hand. */
const inHand = (rig: CharacterRig, side: "l" | "r") => {
  const bone = rig.bone(`hand_${side}`);
  const { grip, direction, palm } = skeletonRest.hands[`hand_${side}`];
  const turned = (v: readonly number[]) => vector(v).transformDirection(bone.matrixWorld);
  const ahead = turned(direction);
  const out = turned(palm);
  const thumb = new Vector3().crossVectors(ahead, out).multiplyScalar(side === "l" ? -1 : 1);
  const middle = vector(grip)
    .sub(vector(skeletonRest.bones[`hand_${side}`].position))
    .applyMatrix4(bone.matrixWorld);
  return { ahead, out, thumb, middle };
};

/** The three bends of a finger, in degrees. */
const bends = (rig: CharacterRig, finger: Finger, side: "l" | "r"): number[] =>
  [1, 2, 3].map((n) => {
    const { w } = rig.bone(`${finger}_${n}_${side}`).quaternion;
    return (2 * Math.acos(Math.min(1, Math.abs(w))) * 180) / Math.PI;
  });

describe.each(SIDES)("fingers of the %s hand", (side) => {
  /** The skin of a hand that holds a ball for a pitch, and the middle of each fingertip. */
  const holding = (grip: PitchGrip) => {
    const rig = rigWith(0.7);
    rig.holdBall(side, 1, grip);
    const { ahead, out } = inHand(rig, side);
    const ball = new Vector3()
      .setFromMatrixPosition(rig.bone(`hand_${side}`).matrixWorld)
      .addScaledVector(ahead, BALL_IN_FINGERS.along)
      .addScaledVector(out, BALL_IN_FINGERS.out);
    const skin = fingersOf(hand, rig, side);
    const ends = fingersOf(hand, rig, side, true);
    rig.dispose();
    const tip = (finger: Finger): Vector3 =>
      ends[finger]
        .reduce((sum, p) => sum.add(p), new Vector3())
        .divideScalar(ends[finger].length)
        .sub(ball);
    const between = (a: Finger, b: Finger) => (tip(a).angleTo(tip(b)) * 180) / Math.PI;
    return { ball, skin, tip, between };
  };

  it.each(PITCHES)("lie on a ball held for a %s", (grip) => {
    const { ball, skin, between } = holding(grip);
    for (const finger of FINGERS) {
      const nearest = Math.min(...skin[finger].map((p) => p.distanceTo(ball))) - BALL_RADIUS;
      expect(nearest * 1000, `${finger} off the ball, mm`).toBeLessThan(4);
      expect(nearest * 1000, `${finger} in the ball, mm`).toBeGreaterThan(-4);
    }
    // Whichever fingers are on top, the thumb comes from the other side.
    const top = grip === "changeup" ? (["middle", "ring"] as const) : (["index", "middle"] as const); // prettier-ignore
    for (const finger of top) expect(between("thumb", finger), finger).toBeGreaterThan(90);
  });

  /**
   * "Make sure the hand grip is proper for all pitch types", with photos of grips on Wikimedia
   * Commons as the baseline.
   */
  it("hold every pitch in its own way", () => {
    const apart = (grip: PitchGrip) => holding(grip).between("index", "middle");
    // A splitter is jammed between two fingers; the ones that turn sideways have them together.
    expect(apart("splitter")).toBeGreaterThan(apart("fastball") * 1.5);
    for (const grip of ["cutter", "slider", "curveball"] as const)
      expect(apart(grip), grip).toBeLessThan(apart("fastball"));
    // First finger and thumb make a circle on the side of a changeup, and only there.
    const circle = (grip: PitchGrip) => {
      const { tip } = holding(grip);
      return tip("thumb").distanceTo(tip("index")) * 1000;
    };
    for (const grip of PITCHES)
      if (grip === "changeup") expect(circle(grip)).toBeLessThan(40);
      else expect(circle(grip), grip).toBeGreaterThan(60);
  });

  it.each([-20, -5, 0, 10, 20, 30])("wrap around a handle that leans %d degrees", (lean) => {
    const rig = rigWith(1);
    rig.hold(side, { lean, share: 1, open: 0 });
    const { ahead, thumb, middle } = inHand(rig, side);
    const angle = (lean * Math.PI) / 180;
    const along = thumb.multiplyScalar(Math.cos(angle)).addScaledVector(ahead, Math.sin(angle));
    const [skin, tips] = [fingersOf(hand, rig, side), fingersOf(hand, rig, side, true)];
    const gapsOf = (points: Vector3[]) =>
      points.map((p) => {
        const from = p.clone().sub(middle);
        return from.addScaledVector(along, -from.dot(along)).length() - HANDLE;
      });
    for (const finger of FINGERS) {
      const gaps = gapsOf(skin[finger]);
      const touches = Math.min(...gaps) * 1000;
      expect(touches, `${finger} off the handle, mm`).toBeLessThan(7);
      // A first joint may press into the glove, out of sight; the end of a finger may not.
      const deepest = Math.min(...gapsOf(tips[finger])) * 1000;
      expect(deepest, `${finger} in the handle, mm`).toBeGreaterThan(-4);
      // No tip points away from it: a finger is about 2 cm thick.
      expect(Math.max(...gapsOf(tips[finger])) * 1000, `${finger} sticks out, mm`).toBeLessThan(37);
    }
    for (const [a, b] of [["index", "middle"], ["middle", "ring"], ["ring", "pinky"]] as const) // prettier-ignore
      bends(rig, a, side).forEach((bend, n) =>
        expect(
          Math.abs(bend - bends(rig, b, side)[n]),
          `${a} and ${b}, joint ${n + 1}`,
        ).toBeLessThan(34),
      );
    rig.dispose();
  });

  it.each([0.35, 0.45, 0.55, 0.7])("hang together in one curl at a grip of %d", (grip) => {
    const rig = rigWith(grip);
    const skin = fingersOf(hand, rig, side);
    for (const [a, b] of [
      ["index", "middle"],
      ["middle", "ring"],
      ["ring", "pinky"],
    ] as const) {
      // prettier-ignore
      bends(rig, a, side).forEach((bend, n) =>
        expect(Math.abs(bend - bends(rig, b, side)[n]), `${a} and ${b}, joint ${n + 1}`).toBeLessThan(15),
      );
      const gap = Math.min(...skin[a].flatMap((p) => skin[b].map((q) => p.distanceTo(q))));
      expect(gap * 1000, `between ${a} and ${b}, mm`).toBeLessThan(6);
    }
    rig.dispose();
  });
});

/** How far round the handle each fingertip comes, in degrees from where the palm meets it. */
it.each(SIDES)(
  "no finger of the %s hand stops short, the index and the little one included",
  (side) => {
    for (const lean of [0, 8, 12, 16, 20]) {
      const rig = rigWith(1);
      rig.hold(side, { lean, share: 1, open: 0 });
      const { ahead, out, thumb, middle } = inHand(rig, side);
      const angle = (lean * Math.PI) / 180;
      const along = thumb.multiplyScalar(Math.cos(angle)).addScaledVector(ahead, Math.sin(angle));
      const onward = ahead.addScaledVector(along, -ahead.dot(along)).normalize();
      const tips = fingersOf(hand, rig, side, true);
      for (const finger of FINGERS.slice(1)) {
        const last = new Vector3().setFromMatrixPosition(
          rig.bone(`${finger}_3_${side}`).matrixWorld,
        );
        const tip = tips[finger].reduce((a, b) =>
          b.distanceTo(last) > a.distanceTo(last) ? b : a,
        );
        const from = tip.clone().sub(middle);
        const round = (Math.atan2(from.dot(onward), -from.dot(out)) * 180) / Math.PI;
        expect((round + 360) % 360, `${finger} at ${lean}`).toBeGreaterThan(180);
        expect((round + 360) % 360, `${finger} at ${lean}`).toBeLessThan(270);
      }
      rig.dispose();
    }
  },
);

describe("the cuff of a batting glove", () => {
  const { hand_l: wrist } = skeletonRest.bones;
  const { direction } = skeletonRest.hands.hand_l;
  const ahead = (part: PartGeometry, i: number) =>
    direction.reduce((n, d, k) => n + d * (part.position[i * 3 + k] - wrist.position[k]), 0);

  it("ends in a straight line past the ragged end of the hand", () => {
    const gloved = withCuff(hand);
    const added = Array.from({ length: gloved.count - hand.count }, (_, i) => hand.count + i);
    const depths = added.map((i) => ahead(gloved, i));
    const edge = Math.min(...depths);
    const bare = Math.min(...Array.from({ length: hand.count }, (_, i) => ahead(hand, i)));
    expect(edge).toBeLessThanOrEqual(bare);
    expect(depths.filter((d) => d - edge < 1e-5).length).toBeGreaterThanOrEqual(40);
  });

  it("faces outward and leaves the hand as it was", () => {
    const gloved = withCuff(hand);
    expect(withCuff(hand)).toBe(gloved);
    expect([...gloved.position.subarray(0, hand.position.length)]).toEqual([...hand.position]);
    const corner = (i: number) => vector([0, 1, 2].map((k) => gloved.position[i * 3 + k]));
    const normal = (i: number) => vector([0, 1, 2].map((k) => gloved.normal[i * 3 + k]));
    let inward = 0;
    for (let t = hand.index.length; t < gloved.index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => gloved.index[t + k]);
      const face = corner(b)
        .sub(corner(a))
        .cross(corner(c).sub(corner(a)));
      if (face.dot(normal(a)) < 0 && face.length() > 1e-9) inward++;
    }
    // Only the rim at the edge, which looks up the arm, may point a little the other way.
    expect(inward).toBeLessThan(40);
  });
});

it("opens the fingers of a hand that is about to take a bat", () => {
  const curl = (open: number): number => {
    const rig = rigWith(0.5);
    rig.hold("r", { lean: 0, share: 0, open });
    const bent = bends(rig, "middle", "r").reduce((sum, bend) => sum + bend, 0);
    rig.dispose();
    return bent;
  };
  expect(curl(0)).toBeGreaterThan(50);
  expect(curl(1)).toBeLessThan(curl(0) * 0.35);
});
