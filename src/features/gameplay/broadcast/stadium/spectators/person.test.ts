import { type BufferGeometry, SRGBColorSpace } from "three";
import { expect, it } from "vitest";

import { type FanStyle, Joint, Tint } from "./fan";
import { buildSpectator } from "./person";
import { createFanTexture } from "./personTexture";

const base: FanStyle = {
  seed: 91,
  age: "adult",
  sex: "male",
  build: "average",
  hair: "short",
  beard: "none",
  cap: false,
  shades: false,
  shirt: "tee",
  pants: "jeans",
  prop: "none",
  team: "neutral",
};
const variants: FanStyle[] = [
  base,
  {
    ...base,
    age: "senior",
    build: "heavy",
    hair: "bald",
    beard: "moustache",
    shirt: "jacket",
    prop: "drink",
    team: "away",
  },
  {
    ...base,
    age: "child",
    sex: "female",
    build: "slim",
    hair: "ponytail",
    cap: true,
    shirt: "hoodie",
    pants: "shorts",
    prop: "foam",
    team: "home",
  },
  {
    ...base,
    age: "teen",
    sex: "female",
    hair: "bob",
    shirt: "jersey",
    prop: "phone",
    team: "away",
  },
  {
    ...base,
    build: "athletic",
    hair: "curls",
    cap: true,
    beard: "beard",
    shades: true,
    shirt: "hoodie",
    pants: "shorts",
    prop: "popcorn",
    team: "home",
  },
  {
    ...base,
    build: "heavy",
    sex: "female",
    hair: "long",
    cap: true,
    shades: true,
    shirt: "jersey",
    prop: "sign",
    team: "home",
  },
  { ...base, build: "slim", hair: "short", shirt: "jacket", pants: "shorts", prop: "glove" },
  {
    ...base,
    age: "adult",
    build: "heavy",
    hair: "ponytail",
    cap: true,
    shades: true,
    beard: "beard",
    shirt: "hoodie",
    pants: "shorts",
    prop: "foam",
    team: "home",
  },
  {
    ...base,
    age: "adult",
    build: "heavy",
    hair: "long",
    cap: true,
    shades: false,
    beard: "beard",
    shirt: "jersey",
    pants: "shorts",
    prop: "popcorn",
    team: "home",
  },
  {
    ...base,
    age: "adult",
    build: "athletic",
    hair: "ponytail",
    cap: false,
    shades: true,
    beard: "beard",
    shirt: "jersey",
    pants: "shorts",
    prop: "foam",
    team: "away",
  },
  {
    ...base,
    age: "adult",
    build: "athletic",
    hair: "ponytail",
    cap: true,
    shades: false,
    beard: "beard",
    shirt: "jersey",
    pants: "shorts",
    prop: "glove",
    team: "home",
  },
];

function vertices(geometry: BufferGeometry, joint: number) {
  const { position, fanJoint } = geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => i)
    .filter((i) => fanJoint.getX(i) === joint)
    .flatMap((i) => [position.getX(i), position.getY(i), position.getZ(i)]);
}

it.each([true, false])(
  "assembles a single indexed posed fan with bounded geometry and rigid props (detailed %s)",
  (detailed) => {
    for (const style of variants) {
      const geometry = buildSpectator(style, detailed);
      const { position, normal, color, fanJoint, fanBlend, fanTint, uv } = geometry.attributes;
      const label = [style.age, style.shirt, style.hair, style.prop].join(" ");
      for (const attribute of [normal, color, fanJoint, fanBlend, fanTint, uv]) {
        expect(attribute.count, label).toBe(position.count);
        expect(attribute.array.every(Number.isFinite), label).toBe(true);
      }
      expect(position.array.every(Number.isFinite), label).toBe(true);
      expect(
        uv.array.every((x) => x >= 0 && x <= 1),
        label,
      ).toBe(true);
      expect(geometry.index!.count / 3, label).toBeLessThanOrEqual(detailed ? 3000 : 700);
      expect(geometry.index!.count / 3, label).toBeGreaterThan(detailed ? 1300 : 300);
      const joints = new Set(fanJoint.array);
      const bends = new Set<string>();
      for (let i = 0; i < position.count; i++) {
        if (!fanBlend.getY(i)) continue;
        const a = fanJoint.getX(i),
          b = fanBlend.getX(i);
        bends.add([Math.min(a, b), Math.max(a, b)].join("-"));
      }
      expect(bends).toEqual(new Set(["0-2", "0-4", "2-3", "4-5", "6-7", "8-9"]));
      for (const j of Object.values(Joint)) {
        const shouldExist =
          j === Joint.Sign
            ? style.prop === "sign"
            : j === Joint.Prop
              ? !["none", "sign"].includes(style.prop)
              : true;
        expect(joints.has(j), label + " joint " + j).toBe(shouldExist);
      }
      const tones = new Set(fanTint.array);
      expect(tones.has(Tint.Skin)).toBe(true);
      expect(tones.has(Tint.Shirt)).toBe(true);
      expect(tones.has(Tint.Pants)).toBe(true);
      if (style.prop !== "none") {
        const points = vertices(geometry, style.prop === "sign" ? Joint.Sign : Joint.Prop);
        expect(Math.max(...points.map(Math.abs))).toBeLessThan(0.42);
      }
      geometry.dispose();
    }
  },
);

it("shares a repeatable mipmapped skin and fabric atlas with neutral trim", () => {
  const texture = createFanTexture();
  expect(texture.colorSpace).toBe(SRGBColorSpace);
  expect(texture.generateMipmaps).toBe(true);
  const { width, height, data } = texture.image;
  if (!data) throw new Error("Missing generated fan texture");
  expect([width, height]).toEqual([256, 256]);
  const sample = (x: number, y: number) => data[(y * width + x) * 4];
  expect(sample(224, 192)).toBe(255);
  expect(sample(82, 56)).toBeLessThan(sample(82, 93));
  const plain = Array.from({ length: 64 }, (_, x) => sample(128 + x, 90));
  const jersey = Array.from({ length: 64 }, (_, x) => sample(192 + x, 90));
  expect(jersey.filter((value, i) => value < plain[i] - 16).length).toBeGreaterThan(6);
  texture.dispose();
});

it("varies anatomy, hair and tailoring independently, with repeatable per-fan detail", () => {
  const original = buildSpectator(base, true);
  const second = buildSpectator({ ...base }, true);
  expect(vertices(original, Joint.Head)).toEqual(vertices(second, Joint.Head));
  for (const change of [
    { seed: 117 },
    { age: "senior" },
    { age: "child" },
    { sex: "female" },
    { hair: "long" },
    { hair: "curls" },
    { shades: true },
    { beard: "beard" },
    { cap: true },
  ] as const) {
    const altered = buildSpectator({ ...base, ...change }, true);
    expect(vertices(original, Joint.Head)).not.toEqual(vertices(altered, Joint.Head));
    altered.dispose();
  }
  for (const change of [
    { shirt: "jersey" },
    { shirt: "jacket" },
    { shirt: "hoodie" },
    { build: "heavy" },
    { build: "athletic" },
    { build: "slim" },
  ] as const) {
    const altered = buildSpectator({ ...base, ...change }, true);
    expect(vertices(original, Joint.Body)).not.toEqual(vertices(altered, Joint.Body));
    altered.dispose();
  }
  original.dispose();
  second.dispose();
});
