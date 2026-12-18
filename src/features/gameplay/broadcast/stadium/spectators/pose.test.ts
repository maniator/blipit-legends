import { Vector3 } from "three";
import { expect, it } from "vitest";

import { ankleY, type FanStyle, Joint, kneeY } from "./fan";
import { type FanPoseInput, writeFanPose } from "./pose";

const fan: FanStyle = {
  seed: 134,
  age: "adult",
  sex: "female",
  build: "average",
  hair: "bob",
  cap: true,
  shades: false,
  beard: "none",
  shirt: "jersey",
  pants: "jeans",
  prop: "none",
  team: "home",
};
const rest: FanPoseInput = {
  style: fan,
  seed: 37,
  time: 1210,
  reaction: 0,
  anticipation: 0,
  stretch: 0,
  yaw: 0,
  pitch: 0,
  walking: false,
  companion: 0,
  reducedMotion: false,
};
const stride = 14 * 12;
function pose(changes: Partial<FanPoseInput> = {}) {
  const data = new Float32Array(stride);
  writeFanPose(data, 0, { ...rest, ...changes });
  return data;
}
function at(data: Float32Array, joint: number, x = 0, y = 0, z = 0) {
  const k = joint * 12;
  const dot = (i: number) => x * data[i] + y * data[i + 1] + z * data[i + 2] + data[i + 3];
  return new Vector3(dot(k), dot(k + 4), dot(k + 8));
}
function palms(data: Float32Array) {
  return [
    at(data, Joint.LeftForearm, 0.212, 0.394, 0.004),
    at(data, Joint.RightForearm, -0.212, 0.394, 0.004),
  ];
}

it("raises free hands between musical responses and closes the palms on the clap", () => {
  const music = { ready: 1, clap: 1, cheer: 0 };
  const reach = (data: Float32Array) => {
    const [left, right] = palms(data);
    return { height: left.y, gap: right.distanceTo(left) };
  };
  let participants = 0;
  for (let seed = 0; seed < 48; seed++) {
    const idle = pose({ seed });
    const onBeat = pose({ seed, music });
    // Some spectators clasp their hands in their lap even while idle.
    if (onBeat.every((value, i) => value === idle[i])) continue;
    participants++;
    const together = reach(onBeat);
    expect(together.gap).toBeLessThan(0.1);
    const apart = reach(pose({ seed, music: { ...music, clap: 0 } }));
    expect(apart.height).toBeGreaterThan(0.89);
    expect(apart.gap).toBeGreaterThan(0.22);
    expect(together.height).toBeGreaterThan(0.89);
  }
  expect(participants).toBeGreaterThan(20);
  expect(participants).toBeLessThan(48);
  expect(pose({ music, reducedMotion: true })).toEqual(pose({ reducedMotion: true }));
  const away = { ...fan, team: "away" } as const;
  expect(pose({ music, style: away })).toEqual(pose({ style: away }));
});

it("writes exactly one track with finite, deterministic orthogonal transforms", () => {
  const data = new Float32Array(stride * 3).fill(NaN);
  writeFanPose(data, 1, rest);
  expect(data.slice(0, stride).every(Number.isNaN)).toBe(true);
  expect(data.slice(2 * stride).every(Number.isNaN)).toBe(true);
  const own = data.slice(stride, 2 * stride);
  expect(own).toEqual(pose());
  expect(own.every(Number.isFinite)).toBe(true);
  for (const j of Object.values(Joint)) {
    const origin = at(own, j),
      x = at(own, j, 1).sub(origin),
      y = at(own, j, 0, 1).sub(origin),
      z = at(own, j, 0, 0, 1).sub(origin);
    expect(x.length()).toBeCloseTo(1);
    expect(y.length()).toBeCloseTo(1);
    expect(x.cross(y).distanceTo(z)).toBeLessThan(0.0001);
  }
  expect(own).not.toEqual(pose({ seed: 99 }));
});
it("keeps the elbows, knees, feet, neckline and palms joined during gestures and walking", () => {
  let maxGap = 0;
  for (const prop of ["none", "sign", "phone", "foam", "glove", "drink", "popcorn"] as const) {
    for (let i = 0; i < 140; i++) {
      const data = pose({
        style: { ...fan, prop },
        time: i * 139,
        walking: prop === "none" && i >= 100,
        reaction: i < 60 ? 0 : i < 88 ? 1 : -1,
        stretch: i < 8 ? 1 : 0,
        companion: 1,
      });
      const [left, right] = palms(data);
      const gap = (a: Vector3, b: Vector3) => {
        maxGap = Math.max(maxGap, a.distanceTo(b));
      };
      gap(at(data, Joint.Body, 0, 1.055), at(data, Joint.Head, 0, 1.055));
      for (const s of [1, -1]) {
        const upper = s === 1 ? Joint.LeftArm : Joint.RightArm,
          lower = upper + 1;
        const thigh = s === 1 ? Joint.LeftThigh : Joint.RightThigh;
        const foot = s === 1 ? Joint.LeftFoot : Joint.RightFoot;
        gap(at(data, Joint.Body, 0.185 * s, 0.98), at(data, upper, 0.185 * s, 0.98));
        gap(at(data, upper, 0.212 * s, 0.7), at(data, lower, 0.212 * s, 0.7));
        gap(at(data, Joint.Body, 0.11 * s, 0.48), at(data, thigh, 0.11 * s, 0.48));
        gap(at(data, thigh, 0.11 * s, kneeY), at(data, thigh + 1, 0.11 * s, kneeY));
        gap(at(data, thigh + 1, 0.11 * s, ankleY), at(data, foot, 0.11 * s, 0.085, 0.39));
      }
      if (prop === "sign") {
        const mid = left.clone().lerp(right, 0.5);
        expect(mid.distanceTo(at(data, Joint.Sign))).toBeLessThan(0.112);
        expect(left.distanceTo(right)).toBeLessThan(0.441);
      } else if (prop !== "none") expect(left.distanceTo(at(data, Joint.Prop))).toBeLessThan(0.082);
    }
  }
  expect(maxGap).toBeLessThan(0.001);
});

it("moves the correct supporters, lengthens the stretch, turns to friends and watches the ball", () => {
  const home = pose({ reaction: 1 }),
    away = pose({ style: { ...fan, team: "away" }, reaction: -1 });
  expect(home).toEqual(away);
  expect(home).not.toEqual(pose({ reaction: -1 }));
  const seated = at(pose(), Joint.Body, 0, 0.48).y;
  const standing = at(pose({ stretch: 1 }), Joint.Body, 0, 0.48).y;
  expect(standing - seated).toBeGreaterThan(0.29);
  const look = (input: Partial<FanPoseInput>) => {
    const v = pose(input);
    return at(v, Joint.Head, 0, 0, 1).sub(at(v, Joint.Head));
  };
  expect(look({ yaw: 0.63, anticipation: 1 }).x).toBeGreaterThan(0.35);
  expect(look({ pitch: 0.42, anticipation: 1 }).y).toBeGreaterThan(0.24);
  const turns = Array.from({ length: 180 }, (_, i) => look({ companion: 1, time: 200 * i }).x);
  expect(Math.max(...turns)).toBeGreaterThan(0.58);
});
it("freezes reduced motion and plants each step at a walking pace", () => {
  expect(pose({ reducedMotion: true })).toEqual(
    pose({ reducedMotion: true, time: 7169, reaction: 1, stretch: 1, anticipation: 1 }),
  );
  let supported = 0;
  for (let i = 0; i < 200; i++) {
    const a = pose({ time: 10 * i, walking: true }),
      b = pose({ time: 10 * i + 10, walking: true });
    if (
      [Joint.LeftFoot, Joint.RightFoot].some((j) => {
        const s = j === Joint.LeftFoot ? 1 : -1;
        const p = at(a, j, 0.11 * s, 0.008, 0.39),
          q = at(b, j, 0.11 * s, 0.008, 0.39);
        return p.y < 0.011 && Math.abs(p.z - q.z - 0.0085) < 0.0001;
      })
    )
      supported++;
  }
  expect(supported).toBeGreaterThan(185);
});

it("releases the seat height and plants the soles inside the riser across ages", () => {
  for (const size of [0.65, 0.69, 0.9, 0.94, 1, 1.055]) {
    for (let seed = 0; seed < 48; seed++) {
      const rest = pose({ seed, size });
      const up = pose({ seed, size, stretch: 1 });
      const seat = at(rest, Joint.Body, 0, 0.398).y * size;
      expect(Math.abs(seat - 0.445)).toBeLessThan(0.009);
      for (const s of [-1, 1]) {
        const foot = s > 0 ? Joint.LeftFoot : Joint.RightFoot;
        const sole = at(up, foot, s * 0.11, 0.008, 0.581);
        expect(sole.y * size).toBeCloseTo(0, 4);
        expect(sole.z * size).toBeLessThan(0.82 * 0.55);
        if (size >= 0.9) expect(at(rest, foot, s * 0.11, 0.008, 0.39).y).toBeCloseTo(0, 4);
      }
    }
  }
});

it("brings food and a straw to the moving mouth and keeps the phone in view", () => {
  for (const prop of ["drink", "popcorn", "phone"] as const) {
    let closest = 1;
    for (let time = 0; time < 25000; time += 50) {
      const sample = pose({ time, style: { ...fan, prop }, yaw: 0.29, pitch: 0.12 });
      const mouth = at(sample, Joint.Head, 0, 1.112, 0.108);
      const point =
        prop === "drink"
          ? at(sample, Joint.Prop, 0.01, 0.142, 0)
          : prop === "popcorn"
            ? palms(sample)[1]
            : at(sample, Joint.Prop);
      if (prop === "phone") {
        const eye = at(sample, Joint.Head, 0, 1.17, 0.1);
        const gaze = at(sample, Joint.Head, 0, 1.17, 1.1).sub(eye);
        closest = Math.min(closest, gaze.angleTo(point.sub(eye)));
      } else closest = Math.min(closest, mouth.distanceTo(point));
    }
    expect(closest, prop).toBeLessThan(prop === "phone" ? 0.43 : prop === "drink" ? 0.008 : 0.062);
  }
});

it("keeps drink and snack elbows clear of the abdomen during a reach", () => {
  let closest = 1;
  for (const prop of ["drink", "popcorn"] as const) {
    const side = prop === "drink" ? 1 : -1;
    for (const seed of [37, 267, 540]) {
      for (let time = 0; time < 18000; time += 70) {
        const d = pose({ seed, time, style: { ...fan, prop, build: "heavy" } });
        const center = at(d, Joint.Body, 0, 0, 0.025);
        const axisX = at(d, Joint.Body, 1, 0, 0.025).sub(center);
        const axisZ = at(d, Joint.Body, 0, 0, 1.025).sub(center);
        const elbow = at(d, side === 1 ? Joint.LeftArm : Joint.RightArm, 0.212 * side, 0.7).sub(
          center,
        );
        closest = Math.min(closest, Math.hypot(elbow.dot(axisX), elbow.dot(axisZ)));
      }
    }
  }
  expect(closest).toBeGreaterThan(0.213);
});
