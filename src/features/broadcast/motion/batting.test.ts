import type { Vec3 } from "@feat/broadcast/field/geometry";
import { describe, expect, it } from "vitest";

import { letsGo } from "./clips/batting";
import { getMotionInfo } from "./sample";
import { BAT, GRIP, handPoint } from "./skeleton";
import { angleBetween, distance, type Moment, momentOf, play } from "./testProbe";
import { addScaled, cross, dot, normalize, rotate, sub } from "./vec";

/**
 * Twelve adult hitters filmed swinging, mean and spread in degrees: Escamilla and others, "A
 * comparison of age level on baseball hitting kinematics", Journal of Applied Biomechanics, 2009.
 * A joint is 0 when straight; a line across the hips or shoulders is 0 pointing at the pitcher and
 * grows as it opens toward third base.
 */
const HITTERS = {
  plant: { frontKnee: [39, 10], backKnee: [46, 16], frontElbow: [59, 10], backElbow: [129, 9], hips: [-10, 5], shoulders: [-24, 9] }, // prettier-ignore
  contact: { frontKnee: [11, 4], backKnee: [66, 10], frontElbow: [18, 6], backElbow: [55, 17], hips: [71, 13], shoulders: [48, 6] }, // prettier-ignore
} as const;
/** How many spreads from the mean still pass for one of them. */
const SPREADS = 2;
/** Every stance, with one hand or two at the end. */
const STYLES = Array.from({ length: 16 }, (_, i) => i / 16);

const DEGREES = 180 / Math.PI;
const bent = (root: Vec3, middle: Vec3, end: Vec3): number =>
  Math.acos(dot(normalize(sub(middle, root)), normalize(sub(end, middle)))) * DEGREES;
const opened = (left: Vec3, right: Vec3): number =>
  Math.atan2(right[2] - left[2], left[0] - right[0]) * DEGREES;
const measured = ({ joints: j }: Moment) => ({
  frontKnee: bent(j.thigh_l, j.calf_l, j.foot_l),
  backKnee: bent(j.thigh_r, j.calf_r, j.foot_r),
  frontElbow: bent(j.upperarm_l, j.lowerarm_l, j.hand_l),
  backElbow: bent(j.upperarm_r, j.lowerarm_r, j.hand_r),
  hips: opened(j.thigh_l, j.thigh_r),
  shoulders: opened(j.upperarm_l, j.upperarm_r),
});

const { markers, duration } = getMotionInfo("bat_swing");
const contact = markers.contact as number;
const swinging = (style: number, t: number): Moment =>
  momentOf("bat_swing", t, { side: "R", style });
const sweetSpot = ({ pose }: Moment): Vec3 =>
  addScaled(pose.handL, normalize(pose.batDir as Vec3), BAT.sweetSpot);

describe("hands on the bat", () => {
  it("keep both wrists straight in the stance, on a take and until the bat comes through", () => {
    const odd: string[] = [];
    const waits = [
      ["bat_stance", getMotionInfo("bat_stance").duration],
      ["bat_take", getMotionInfo("bat_take").duration],
      ["bat_swing", markers.plant as number],
    ] as const;
    for (const [name, until] of waits)
      for (const side of ["R", "L"] as const)
        for (const style of STYLES)
          for (let t = 0; t <= until; t += 0.1) {
            const { pose, joints } = momentOf(name, t, { side, style });
            for (const [hand, palm, elbow, wrist] of [
              [pose.handDirL, pose.palmL, joints.lowerarm_l, joints.hand_l],
              [pose.handDirR, pose.palmR, joints.lowerarm_r, joints.hand_r],
            ]) {
              const forearm = normalize(sub(wrist, elbow));
              // Curled toward the palm, or cocked toward the thumb or the little finger.
              const curl = Math.atan2(dot(forearm, palm), dot(forearm, hand)) * DEGREES;
              const cocked = Math.asin(dot(forearm, normalize(cross(hand, palm)))) * DEGREES;
              if (Math.abs(curl) > 15 || Math.abs(cocked) > 30)
                odd.push(`${name} ${side} ${style} ${t.toFixed(1)}: ${curl.toFixed()}, ${cocked.toFixed()}`); // prettier-ignore
            }
          }
    expect(odd).toEqual([]);
  });

  it("turn over gently as the bat comes up into the stance", () => {
    for (const side of ["R", "L"] as const)
      for (const style of STYLES) {
        const moments = play("bat_step_in", { side, style }).filter(({ t }) => t > 2.1);
        for (let i = 1; i < moments.length; i += 1)
          for (const hand of ["hand_l", "hand_r"] as const) {
            const [a, b] = [moments[i - 1].rotations[hand], moments[i].rotations[hand]];
            expect(angleBetween(a, b) * 120, `${side} ${style} ${moments[i].t}`).toBeLessThan(14);
          }
      }
  });

  it.each([
    ["bat_loosen", 0.85],
    ["bat_relax", Infinity],
    ["bat_twist", Infinity],
  ] as const)("carry the bat round the head at an easy pace in %s", (name, until) => {
    const head = ({ joints, rotations }: Moment): Vec3 =>
      addScaled(joints.head, rotate(rotations.head, [0, 1, 0]), 0.12);
    const along = ({ pose }: Moment, up: number): Vec3 =>
      addScaled(
        handPoint("l", { wrist: pose.handL, dir: pose.handDirL, palm: pose.palmL }, GRIP),
        normalize(pose.batDir as Vec3),
        up,
      );
    let nearest = Infinity;
    let fastest = 0;
    for (const style of STYLES) {
      const moments = play(name, { side: "R", style }, 60).filter(({ t }) => t <= until);
      moments.forEach((moment, i) => {
        for (let up = 0.1; up <= 0.8; up += 0.1)
          nearest = Math.min(nearest, distance(along(moment, up), head(moment)));
        if (i > 0)
          fastest = Math.max(fastest, distance(along(moment, 0.7), along(moments[i - 1], 0.7)));
      });
    }
    // A helmet's radius and half a barrel, give or take a centimetre.
    expect(nearest).toBeGreaterThan(0.14);
    expect(fastest * 60).toBeLessThan(6);
  });
});

describe("a swing against people who were measured", () => {
  it.each(["plant", "contact"] as const)("bends and turns like them at %s", (marker) => {
    const odd: string[] = [];
    for (const style of STYLES) {
      const ours = measured(swinging(style, markers[marker] as number));
      for (const [name, [mean, spread]] of Object.entries(HITTERS[marker])) {
        const value = ours[name as keyof typeof ours];
        if (Math.abs(value - mean) > SPREADS * spread)
          odd.push(`${style} ${name} ${value.toFixed(0)}, theirs ${mean}`);
      }
    }
    expect(odd).toEqual([]);
  });

  it("drives up off a front leg that gives first and then locks", () => {
    for (const style of STYLES) {
      const knee = (t: number): number => measured(swinging(style, t)).frontKnee;
      expect(knee(contact - 0.14)).toBeGreaterThan(knee(markers.plant as number) + 5);
      expect(knee(contact - 0.14) - knee(contact)).toBeGreaterThan(25);
    }
  });

  it("brings the bat through at a big hitter's speed, fastest near the ball", () => {
    for (const style of STYLES) {
      const speed = (t: number): number =>
        distance(sweetSpot(swinging(style, t + 0.004)), sweetSpot(swinging(style, t - 0.004))) /
        0.008;
      expect(speed(contact)).toBeGreaterThan(24);
      expect(speed(contact)).toBeLessThan(34);
      expect(speed(contact - 0.12)).toBeLessThan(12);
      expect(speed(contact + 0.2)).toBeLessThan(16);
    }
  });

  it("never stands frozen between the ball and being back at rest", () => {
    const still: string[] = [];
    for (const style of STYLES) {
      const after = [
        ...play("bat_swing", { side: "R", style }, 20).filter(({ t }) => t >= contact),
        ...play("bat_recover", { side: "R", style }, 20).filter(({ t }) => t > 0 && t < 0.75),
      ].map(sweetSpot);
      // Over a fifth of a second, wherever it begins, the barrel visibly moves.
      for (let i = 4; i < after.length; i += 1) {
        const moved = distance(after[i - 4], after[i]);
        if (moved < 0.04)
          still.push(`${style} ${(contact + i / 20).toFixed(2)} ${moved.toFixed(3)}`);
      }
    }
    expect(still).toEqual([]);
  });

  it("strides at a pitch the same way whether or not the swing comes", () => {
    for (const style of STYLES) {
      for (let t = 0; t <= 0.4; t += 0.05) {
        const [swung, taken] = [swinging(style, t), momentOf("bat_take", t, { side: "R", style })];
        for (const joint of ["pelvis", "foot_l", "hand_l", "hand_r"] as const)
          expect(distance(swung.joints[joint], taken.joints[joint])).toBeLessThan(0.02);
      }
    }
  });
});

describe("the end of a swing", () => {
  const apart = (motion: "bat_swing" | "bat_recover" | "bat_drop_run", style: number, t: number) =>
    distance(
      momentOf(motion, t, { side: "R", style }).pose.handL,
      momentOf(motion, t, { side: "R", style }).pose.handR,
    );

  it("lets some hitters take the top hand off, and never before the ball is gone", () => {
    const open = STYLES.filter((style) => apart("bat_swing", style, duration) > 0.25);
    expect(open).toEqual(STYLES.filter(letsGo));
    expect(open.length).toBeGreaterThan(3);
    expect(open.length).toBeLessThan(STYLES.length / 2);
    for (const style of STYLES)
      expect(apart("bat_swing", style, contact + 0.12)).toBeLessThan(0.15);
  });

  it("keeps one hand out of the other, wherever the ball goes", () => {
    const close: string[] = [];
    for (const style of STYLES) {
      for (const pull of [-1, 0, 1])
        for (const loft of [-1, 0, 1])
          for (let t = contact - 0.1; t <= duration; t += 1 / 60) {
            const { pose } = momentOf("bat_swing", t, { side: "R", style, aim: { pull, loft } });
            const gap = distance(pose.handL, pose.handR);
            if (gap < 0.05)
              close.push(`${style} ${pull} ${loft} ${t.toFixed(2)} ${gap.toFixed(3)}`);
          }
      for (let t = 0; t <= 0.3; t += 1 / 60)
        expect(apart("bat_recover", style, t)).toBeGreaterThan(0.05);
    }
    expect(close).toEqual([]);
  });

  it("carries the body on through the finish", () => {
    for (const style of STYLES) {
      const hips = play("bat_swing", { side: "R", style }, 20)
        .filter(({ t }) => t >= contact)
        .map(({ joints }) => joints.pelvis);
      for (let i = 4; i < hips.length; i += 1)
        expect(distance(hips[i - 4], hips[i])).toBeGreaterThan(0.015);
    }
  });

  it.each(["bat_recover", "bat_drop_run"] as const)(
    "goes on into %s with the same hands",
    (next) => {
      for (const style of STYLES) {
        const [end, begin] = [
          momentOf("bat_swing", duration, { side: "R", style }).pose,
          momentOf(next, 0, { side: "R", style }).pose,
        ];
        expect(distance(end.handL, begin.handL)).toBeLessThan(0.01);
        expect(distance(end.handR, begin.handR)).toBeLessThan(0.01);
      }
    },
  );
});
