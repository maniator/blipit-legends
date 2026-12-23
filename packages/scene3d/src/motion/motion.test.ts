import { describe, expect, it } from "vitest";

import type { Vec3 } from "../field/geometry";
import { solePoint } from "./reach";
import { CLIPS, GAITS, isLocomotion } from "./registry";
import {
  getMotionExit,
  getMotionInfo,
  getMotionPoint,
  ONE_SIDED,
  planMotionSteps,
  sampleMotion,
} from "./sample";
import { BAT, REST_SKELETON } from "./skeleton";
import {
  ALL_MOTIONS,
  angleBetween,
  distance,
  footDrift,
  type Moment,
  momentOf,
  play,
} from "./testProbe";
import type { BoneName, MotionName, MotionParams } from "./types";
import { add, dot, normalize, reject, rotate, sub } from "./vec";

const RIGHT: MotionParams = { side: "R", style: 0.5 };
const LEFT: MotionParams = { side: "L", style: 0.5 };
const LIMBS: [BoneName, BoneName][] = [
  ["upperarm_l", "lowerarm_l"],
  ["lowerarm_l", "hand_l"],
  ["upperarm_r", "lowerarm_r"],
  ["lowerarm_r", "hand_r"],
  ["thigh_l", "calf_l"],
  ["calf_l", "foot_l"],
  ["thigh_r", "calf_r"],
  ["calf_r", "foot_r"],
];
/**
 * A thrower's upper arm turns in its socket at 7,000 degrees a second, about 120 rad/s, the fastest
 * any human joint moves (Fleisig et al. 1999). No other bone gets near it.
 */
const THROWS = /^(pitch_(windup|stretch)|catcher_throw|field_(throw|toss|pivot)|warmup_throw)$/;
/** Sliding along the dirt is the point of these. */
const SLIDES = new Set<MotionName>([
  "slide_feet",
  "slide_popup",
  "slide_hook",
  "slide_head",
  "field_dive",
  "field_layout",
]);

describe.each(ALL_MOTIONS)("%s", (name) => {
  const moments = play(name, RIGHT);

  it("keeps every joint finite and every limb its own length", () => {
    for (const { joints, rotations } of moments) {
      expect(Object.values(rotations).flat().every(Number.isFinite)).toBe(true);
      for (const [from, to] of LIMBS) {
        const rest = distance(REST_SKELETON.bones[from].position, REST_SKELETON.bones[to].position);
        expect(Math.abs(distance(joints[from], joints[to]) - rest)).toBeLessThan(1e-6);
      }
    }
  });

  it("puts wrists and ankles where the motion asks", () => {
    let worst = 0;
    for (const { pose, joints } of moments) {
      worst = Math.max(
        worst,
        distance(joints.hand_l, pose.handL),
        distance(joints.hand_r, pose.handR),
        distance(joints.foot_l, pose.footL),
        distance(joints.foot_r, pose.footR),
      );
    }
    expect(worst).toBeLessThan(0.03);
  });

  it("moves continuously, within what joints can do", () => {
    let hand = 0;
    let turn = 0;
    let shoulder = 0;
    for (let i = 1; i < moments.length; i += 1) {
      const [a, b] = [moments[i - 1], moments[i]];
      const dt = b.t - a.t;
      for (const wrist of ["hand_l", "hand_r"] as const) {
        hand = Math.max(hand, distance(a.joints[wrist], b.joints[wrist]) / dt);
      }
      for (const bone of Object.keys(a.rotations) as BoneName[]) {
        // Toes snap flat within a frame or two of touching down.
        if (bone.startsWith("ball")) continue;
        const rate = angleBetween(a.rotations[bone], b.rotations[bone]) / dt;
        if (bone === "upperarm_r" && THROWS.test(name)) shoulder = Math.max(shoulder, rate);
        else turn = Math.max(turn, rate);
      }
    }
    // A hard throw moves the wrist at about 25-30 m/s; a joint that flips turns at hundreds of rad/s.
    expect(hand).toBeLessThan(32);
    expect(turn).toBeLessThan(45);
    expect(shoulder).toBeLessThan(80);
  });

  it("never bends a knee backward or sinks into the ground", () => {
    let lowest = Infinity;
    for (const { joints, rotations } of moments) {
      for (const side of ["l", "r"] as const) {
        const [hip, knee, ankle] = [
          joints[`thigh_${side}`],
          joints[`calf_${side}`],
          joints[`foot_${side}`],
        ];
        const line = normalize(sub(ankle, hip));
        const out = reject(sub(knee, hip), line);
        const forward = rotate(rotations.pelvis, [side === "l" ? 0.6 : -0.6, 0, 1]);
        // Only a clear bend has a meaningful direction.
        if (Math.hypot(...out) > 0.08) expect(dot(normalize(out), forward)).toBeGreaterThan(-0.3);
      }
      lowest = Math.min(lowest, ...Object.values(joints).map((p) => p[1]));
    }
    expect(lowest).toBeGreaterThan(-0.07);
  });

  it("does not skate on planted feet", () => {
    if (SLIDES.has(name)) return;
    const speed = isLocomotion(name) ? GAITS[name].speed : 0;
    // A pitcher's back toe drags off the rubber as the hips pull it forward.
    const drags = name === "pitch_windup" || name === "pitch_stretch";
    expect(footDrift(moments, "l", speed)).toBeLessThan(0.02);
    // Smoothing the dirt is done by dragging the right foot over it.
    if (name === "field_smooth") return;
    expect(footDrift(moments, "r", speed)).toBeLessThan(drags ? 0.16 : 0.02);
  });

  it("reports markers inside its duration", () => {
    const { duration, markers } = getMotionInfo(name);
    for (const at of Object.values(markers)) {
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(duration);
    }
  });

  it("closes its loop", () => {
    const { duration, loop } = getMotionInfo(name);
    if (!loop) return;
    const [first, last] = [momentOf(name, 0, RIGHT), momentOf(name, duration - 1e-6, RIGHT)];
    for (const bone of Object.keys(first.joints) as BoneName[]) {
      expect(distance(first.joints[bone], last.joints[bone])).toBeLessThan(0.005);
    }
  });

  it("is an exact mirror image for left-handers", () => {
    if (name === "bat_drop_run" || name === "bat_bunt_run") return; // First base is not on the mirrored side.
    const t = getMotionInfo(name).duration * 0.4;
    const [r, l] = [momentOf(name, t, RIGHT).joints, momentOf(name, t, LEFT).joints];
    for (const bone of ["hand_r", "foot_r", "calf_l", "head"] as const) {
      const other = bone.replace(/_[lr]$/, (s) => (s === "_l" ? "_r" : "_l")) as BoneName;
      const [x, y, z] = l[other];
      expect(distance(r[bone], [-x, y, z])).toBeLessThan(1e-6);
    }
  });

  it("gives the same pose for the same inputs, in any order", () => {
    const before = sampleMotion(name, 0.3, RIGHT);
    sampleMotion(name, 0.9, LEFT);
    expect(sampleMotion(name, 0.3, RIGHT)).toEqual(before);
  });
});

describe("left and right", () => {
  // Compiled movements are shared by both hands, so whatever differs by hand has to say so.
  it.each(Object.keys(CLIPS) as (keyof typeof CLIPS)[])("%s is told apart if need be", (name) => {
    const built = (["R", "L"] as const).map((side) =>
      JSON.stringify(CLIPS[name]({ side, style: 0.5 })),
    );
    expect(built[0] !== built[1]).toBe(ONE_SIDED.has(name));
  });
});

it("keeps the elbow at the ribs while the ball is hidden behind the back", () => {
  for (const name of ["pitch_sign_nod", "pitch_sign_shake"] as const)
    for (const t of [0.75, 1.1, 1.5]) {
      const { joints } = momentOf(name, t, { side: "R", style: 0.5 });
      // Level with the shoulder, the shoulder bulges and the sleeve tears.
      expect(joints.lowerarm_r[1]).toBeLessThan(joints.upperarm_r[1] - 0.12);
    }
});

describe("neighboring motions", () => {
  const chains: [MotionName, MotionName][] = [
    ["pitch_set", "pitch_windup"],
    ["pitch_set", "pitch_stretch"],
    ["pitch_windup", "pitch_recover"],
    ["pitch_stretch", "pitch_recover"],
    ["bat_stance", "bat_swing"],
    ["bat_swing", "bat_drop_run"],
    ["bat_drop_run", "run"],
    ["bat_take", "bat_stance"],
    ["bat_swing", "bat_recover"],
    ["bat_recover", "bat_rest"],
    ["bat_bunt", "bat_bunt_run"],
    ["bat_bunt_run", "run"],
    ["catcher_crouch", "catcher_receive"],
    ["catcher_receive", "catcher_throw"],
    ["field_ready", "field_ground"],
    ["field_ready", "field_backhand"],
    ["field_ready", "field_dive"],
    ["run", "field_layout"],
    ["field_ground", "field_throw"],
    ["field_backhand", "field_throw"],
    ["runner_lead", "runner_break"],
    ["runner_break", "run"],
    ["runner_tag", "runner_tag_break"],
    ["runner_tag_break", "run"],
    ["run", "slide_feet"],
    ["run", "slide_popup"],
    ["run", "slide_hook"],
    ["run", "slide_head"],
    ["slide_feet", "stand"],
    ["slide_popup", "stand"],
    ["slide_hook", "stand"],
    ["slide_head", "stand"],
    ["pitch_sign_nod", "pitch_set"],
    ["pitch_sign_shake", "pitch_set"],
    ["catcher_rise", "stand"],
    ["catcher_squat", "catcher_crouch"],
    ["bat_step_out", "bat_rest"],
    ["bat_stance", "bat_plunked_high"],
    ["bat_plunked_high", "bat_rest"],
    ["bat_stance", "bat_plunked_low"],
    ["bat_plunked_low", "bat_rest"],
    ["bat_stance", "bat_plunked_arm"],
    ["bat_plunked_arm", "bat_rest"],
    ["bat_stance", "bat_plunked_tough"],
    ["bat_plunked_tough", "bat_rest"],
    ["bat_stance", "bat_plunked_stare"],
    ["bat_plunked_stare", "bat_rest"],
    ["bat_stance", "bat_plunked_hop"],
    ["bat_plunked_hop", "bat_rest"],
    ["bat_stance", "bat_plunked_knee"],
    ["bat_plunked_knee", "bat_rest"],
    ["bat_stance", "bat_plunked_fall"],
    ["bat_plunked_fall", "bat_rest"],
    ["bat_stance", "bat_plunked_fired"],
    ["bat_plunked_fired", "bat_rest"],
    ["bat_step_in", "bat_stance"],
    ["bat_stance", "bat_relax"],
    ["bat_relax", "bat_stance"],
    ["bat_rest", "bat_leave"],
    ["bat_leave", "bat_rest"],
    ["field_creep", "field_ready"],
    ["umpire_rise", "stand"],
    ["umpire_crouch", "umpire_ready"],
    ["runner_settle", "runner_lead"],
    ["runner_extend", "runner_lead"],
    ["runner_retreat", "runner_lead"],
    ["field_watch", "field_drift"],
    ["field_drift", "field_watch"],
    ["field_fake", "field_fake"],
  ];
  it.each(chains)("%s ends where %s begins", (from, to) => {
    const { duration, loop } = getMotionInfo(from);
    const exit = getMotionExit(from, RIGHT);
    // Runs join their neighbors at the speed a runner has by then.
    const quick = { ...RIGHT, footfalls: planMotionSteps("run", (t) => 7 * t, { t0: 0, t1: 4 }) };
    const end = momentOf(from, loop ? 0 : duration, from === "run" ? quick : RIGHT).joints;
    const start = momentOf(to, 0, to === "run" ? quick : RIGHT).joints;
    const [c, s] = [Math.cos(exit.yaw), Math.sin(exit.yaw)];
    for (const bone of Object.keys(end) as BoneName[]) {
      const [x, y, z] = start[bone];
      const placed = add([x * c + z * s, y, z * c - x * s], [exit.x, 0, exit.z]);
      expect(distance(end[bone], placed)).toBeLessThan(0.07);
    }
  });
});

describe("baseball mechanics", () => {
  it("keeps both hands on the handle from stance to follow-through", () => {
    for (const side of ["R", "L"] as const) {
      for (const { pose } of play("bat_swing", { side, style: 0.5 })) {
        const grip = (hand: Vec3, dir: Vec3, palm: Vec3): Vec3 =>
          add(hand, [0, 1, 2].map((k) => dir[k] * 0.088 + palm[k] * 0.03) as unknown as Vec3);
        const left = grip(pose.handL, pose.handDirL, pose.palmL);
        const right = grip(pose.handR, pose.handDirR, pose.palmR);
        const [bottom, top] = side === "R" ? [left, right] : [right, left];
        const between = sub(top, bottom);
        expect(pose.batDir).not.toBeNull();
        expect(Math.hypot(...between)).toBeCloseTo(BAT.topHand, 2);
        expect(dot(normalize(between), pose.batDir as Vec3)).toBeGreaterThan(0.99);
      }
    }
  });

  it("carries the throwing hand steadily forward into the release", () => {
    const at = getMotionInfo("pitch_windup").markers.release as number;
    let last = -Infinity;
    for (let t = at - 0.06; t <= at + 0.02; t += 0.005) {
      const z = momentOf("pitch_windup", t, RIGHT).joints.hand_r[2];
      expect(z).toBeGreaterThan(last);
      last = z;
    }
  });

  it("leads with the hips, then the chest, then the arm", () => {
    const at = getMotionInfo("pitch_windup").markers.release as number;
    const peak = (value: (t: number) => number): number => {
      let best = { t: 0, rate: 0 };
      for (let t = at - 0.35; t < at + 0.05; t += 0.004) {
        const rate = Math.abs(value(t + 0.004) - value(t));
        if (rate > best.rate) best = { t, rate };
      }
      return best.t;
    };
    const pose = (t: number) => sampleMotion("pitch_windup", t, RIGHT);
    const hips = peak((t) => pose(t).pelvisRot[0]);
    const hand = peak((t) => pose(t).handR[2]);
    expect(hips).toBeLessThan(hand - 0.02);
  });

  it("leaves the box at first-base speed within 1.2 seconds", () => {
    const { duration } = getMotionInfo("bat_drop_run");
    const from = sampleMotion("bat_drop_run", duration - 0.05, RIGHT).pelvis;
    const to = sampleMotion("bat_drop_run", duration, RIGHT).pelvis;
    expect(duration).toBeLessThanOrEqual(1.2);
    expect(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.05).toBeGreaterThan(6);
  });

  it.each([1, 2.5, 5, 7.5, 9])("runs without foot skating at %s m/s", (speed) => {
    const moments = play("run", { ...RIGHT, speed }, 240);
    expect(footDrift(moments, "l", speed)).toBeLessThan(0.02);
    expect(footDrift(moments, "r", speed)).toBeLessThan(0.02);
  });

  /** From rest to full speed and, unless carrying on, back to a stop. */
  const journey = (total: number, seconds: number, carry: boolean) => {
    const down = carry ? 0 : 0.6;
    const top = total / (seconds - 0.45 - down / 2);
    return (t: number): number => {
      if (t < 0.9) return (top * t * t) / 1.8;
      const left = Math.max(0, seconds - t);
      return left < down ? total - (top * left * left) / (2 * down) : top * (t - 0.45);
    };
  };

  it.each([
    ["run", 27.4, 4.4, true],
    ["run", 15, 2.8, false],
    ["jog", 30, 6.7, false],
    ["walk", 6, 4.6, false],
  ] as const)(
    "puts each foot down once per step: %s %s m in %s s",
    (name, total, seconds, carry) => {
      const travelled = journey(total, seconds, carry);
      const footfalls = planMotionSteps(name, travelled, { t0: 0, t1: seconds });
      expect(footfalls[0].at).toBe(0);
      expect(footfalls[footfalls.length - 1].at).toBeCloseTo(total, 6);
      if (carry) expect(footfalls.length % 2).toBe(1);
      const down: Record<"l" | "r", number | null> = { l: null, r: null };
      for (let t = 0; t < seconds; t += 1 / 120) {
        const pose = sampleMotion(name, t, { ...RIGHT, footfalls, travelled: travelled(t) });
        for (const side of ["l", "r"] as const) {
          const [, y, z] = solePoint(pose, side);
          const spot = z + travelled(t);
          if (y > 0.001) down[side] = null;
          else {
            down[side] ??= spot;
            expect(Math.abs(spot - (down[side] ?? 0))).toBeLessThan(0.03);
          }
        }
      }
    },
  );

  // Dorn, Schache & Pandy (2012), table 2: speed, stride rate (Hz), time on the ground (s).
  it.each([
    [3.49, 1.31, 0.243],
    [5.17, 1.47, 0.188],
    [6.96, 1.75, 0.145],
    [8.99, 2.18, 0.118],
  ])("runs at %s m/s with the rhythm of a real runner", (speed, rate, contact) => {
    const travelled = (t: number): number => speed * t;
    const footfalls = planMotionSteps("run", travelled, { t0: 0, t1: 6 });
    const steps = footfalls.length - 1;
    expect(steps / 2 / 6 / rate).toBeGreaterThan(0.9);
    expect(steps / 2 / 6 / rate).toBeLessThan(1.1);
    let grounded = 0;
    const heights: number[] = [];
    for (let i = 0; i < 6 * 240; i += 1) {
      const t = i / 240;
      const pose = sampleMotion("run", t, { ...RIGHT, footfalls, travelled: travelled(t) });
      if (solePoint(pose, "l")[1] <= 0.001) grounded += 1 / 240;
      heights.push(pose.pelvis[1]);
    }
    expect(grounded / (steps / 2) / contact).toBeGreaterThan(0.85);
    expect(grounded / (steps / 2) / contact).toBeLessThan(1.15);
    // Bouncing higher than this reads as hopping.
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.09);
  });

  const targets: [MotionName, "contact" | "catch", Vec3][] = [
    ["bat_swing", "contact", [0.2, 0.5, 0.95]],
    ["bat_swing", "contact", [0.5, 1.1, 0.75]],
    ["bat_bunt", "contact", [0.3, 0.7, 0.9]],
    ["field_ground", "catch", [0.15, 0.1, 0.6]],
    ["field_catch_high", "catch", [0.2, 2.0, 0.4]],
    ["field_dive", "catch", [1.7, 0.35, 0.4]],
    ["field_dive", "catch", [-1.5, 0.35, 0.3]],
    ["field_layout", "catch", [0.2, 0.4, 3.1]],
    ["field_wall_catch", "catch", [0.35, 2.1, -0.75]],
    ["field_wall_leap", "catch", [0.1, 2.7, -0.7]],
    ["catcher_receive", "catch", [0.2, 0.5, 0.6]],
  ];
  it.each(targets)("%s meets the ball where it is (%s at %s)", (name, marker, target) => {
    for (const side of ["R", "L"] as const) {
      const at: Vec3 = side === "R" ? target : [-target[0], target[1], target[2]];
      const point = getMotionPoint(name, marker, { side, style: 0.5, target: at }) as Vec3;
      expect(distance(point, at)).toBeLessThan(0.01);
      const t = getMotionInfo(name).markers[marker] as number;
      const { pose, joints } = momentOf(name, t, { side, style: 0.5, target: at });
      expect(distance(joints.hand_l, pose.handL)).toBeLessThan(0.06);
      expect(distance(joints.hand_r, pose.handR)).toBeLessThan(0.06);
    }
  });
});

describe("swings by where the ball goes", () => {
  const swingTo = (pull: number, loft: number, style = 0): Moment[] =>
    play("bat_swing", { side: "R", style, aim: { pull, loft } });
  const at = (moments: Moment[], t: number) => moments[Math.round(t * 120)].pose;
  const { markers, duration } = getMotionInfo("bat_swing");
  const contact = markers.contact ?? 0;

  it("turns the barrel round further on a pulled ball", () => {
    const pulled = at(swingTo(1, 0), contact).batDir as Vec3;
    const other = at(swingTo(-1, 0), contact).batDir as Vec3;
    expect(pulled[0] - other[0]).toBeGreaterThan(0.3);
  });

  it("finishes higher on a fly ball than on a grounder", () => {
    const fly = at(swingTo(0, 1), contact + 0.2);
    const grounder = at(swingTo(0, -1), contact + 0.2);
    expect(fly.handL[1] - grounder.handL[1]).toBeGreaterThan(0.12);
  });

  it("stays within what joints can do, and ends the same way for the run to first", () => {
    for (const style of [0, 1 / 16]) {
      const end = at(swingTo(0, 0, style), duration).handL;
      for (const [pull, loft] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        // prettier-ignore
        const moments = swingTo(pull, loft, style);
        let turn = 0;
        for (let i = 1; i < moments.length; i += 1)
          for (const bone of ["hand_l", "hand_r", "lowerarm_l", "lowerarm_r"] as const)
            turn = Math.max(
              turn,
              angleBetween(moments[i - 1].rotations[bone], moments[i].rotations[bone]) * 120,
            );
        expect(turn).toBeLessThan(56);
        expect(distance(at(moments, duration).handL, end)).toBeLessThan(0.01);
      }
    }
  });
});

describe("turns at a run", () => {
  it.each(["L", "R"] as const)("%s runners lean into them", (side) => {
    const hips = (turning: number) =>
      sampleMotion("run", 0.2, { side, speed: 7, travelled: 1.4, turning }).pelvis[0];
    expect(hips(1.2) - hips(0)).toBeGreaterThan(0.05);
    expect(hips(-1.2) - hips(0)).toBeLessThan(-0.05);
  });
});

it("a batter chasing a pitch far outside stays on their feet", () => {
  const { contact = 0 } = getMotionInfo("bat_swing").markers;
  for (const side of ["R", "L"] as const)
    for (const height of [0.4, 0.8, 1.2]) {
      // The plate is in front of a batter, about three quarters of a metre away.
      const target: Vec3 = [side === "R" ? 0.6 : -0.6, height, 1.6];
      const { pelvis, footL, footR } = sampleMotion("bat_swing", contact, {
        side,
        style: 0.5,
        target,
      });
      expect(pelvis[2] - Math.max(footL[2], footR[2])).toBeLessThan(0.2);
    }
});
