import { MathUtils, Vector3 } from "three";

import { panels } from "./panels";

const TAU = Math.PI * 2;
const lace = 0x4a2a18;
const welt = 0x643419;
const edge = 0xc38a58;
const leather = 0x915332;

/** In the palm's frame, +Y follows the fingers and +Z faces the pitch.
 * The measured socket sits 40 mm above the deepest part of the pocket.
 * Keep that bed fixed as the padded rails roll around the ball. */
export function fieldingGlove(side: string, catcher: boolean) {
  const { panel, binding, finish } = panels();
  const sign = side === "left" ? 1 : -1;
  const width = catcher ? 0.116 : 0.104;
  const length = catcher ? 0.112 : 0.123;

  function face(u: number, r: number) {
    const a = TAU * u;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const heel = MathUtils.smoothstep(y, -1, -0.24);
    const thumb = MathUtils.smoothstep(-x, 0.22, 0.61);
    const pad = MathUtils.smoothstep(r, 0.38, 0.82) - MathUtils.smoothstep(r, 0.82, 1.04);
    const notch = MathUtils.smoothstep(-x, 0.24, 0.56) * MathUtils.smoothstep(y, 0.45, 0.85);
    const lip = (0.032 + 0.025 * thumb) * pad;
    const thumbPad =
      MathUtils.smoothstep(-x, 0.23, 0.48) * (1 - MathUtils.smoothstep(Math.abs(y), 0.24, 0.6));
    const z = 0.043 + (0.022 * r * r + lip + 0.016 * thumbPad) * heel;
    // Four long padded stalls above the web, with a deeper break at
    // the thumb. Leave a catcher's continuous round rim intact.
    const stall = catcher
      ? 0
      : MathUtils.smoothstep(y, 0.31, 0.83) *
        (1 - MathUtils.smoothstep(u, 0.25, 0.31)) *
        (0.031 + 0.008 * Math.cos(16 * a));
    return new Vector3(
      sign * (x * width * (0.78 + 0.22 * heel) + 0.016 * y - 0.012 * thumb),
      0.105 + y * length - 0.034 * notch + stall,
      z,
    );
  }
  function back(u: number, r: number) {
    const p = face(u, r);
    const fingers = MathUtils.smoothstep(p.y, 0.09, 0.18);
    const flutes = Math.cos(p.x * 170);
    const roll = MathUtils.smoothstep(r, 0.74, 1);
    p.z =
      -0.035 +
      0.016 * r * r +
      (0.036 + flutes * 0.003) * fingers +
      (0.055 - 0.035 * fingers) * roll;
    return p;
  }

  panel({
    rows: 10,
    cols: 32,
    radial: true,
    point: face,
    color(u, r) {
      if (r < 0.45) return 0x784226;
      if (r < 0.6) return 0xa15e34;
      if (u > 0.285 && u < 0.42) return 0x4d2a19;
      if (u > 0.42 && u < 0.62) return leather;
      if (r > 0.94) return lace;
      return 0xa9673f;
    },
  });
  panel({ rows: 6, cols: 32, radial: true, point: back, color: leather });
  function rim(u: number, v: number) {
    const p = face(u, 1).lerp(back(u, 1), v);
    const bulge = Math.sin(v * Math.PI) * 0.009;
    p.x += sign * Math.cos(u * TAU) * bulge;
    p.y += Math.sin(u * TAU) * bulge;
    return p;
  }
  panel({ rows: 4, cols: 32, color: welt, point: rim });
  binding({ path: (t) => face(t, 0.9), radius: 0.002, steps: 32, color: edge });
  for (const u of [0.28, 0.424]) {
    binding({ path: (t) => face(u, 0.41 + 0.55 * t), radius: 0.003, steps: 6, color: lace });
  }
  for (const r of [0.55, 0.67, 0.79]) {
    binding({ path: (t) => face(0.283 + 0.14 * t, r), radius: 0.003, steps: 5, color: edge });
  }
  // Cross-lacing through the padded rim and into the web at the thumb.
  for (let i = 0; i < 17; i++) {
    binding({
      steps: 6,
      radius: 0.0024,
      color: lace,
      path: (t) => {
        const u = (i + t * 0.57) / 17;
        const p = t < 0.5 ? face(u, 0.7 + 0.6 * t) : rim(u, 1.5 * t - 0.75);
        if (t < 0.5) p.z += t === 0 ? -0.007 : 0.0018;
        else {
          const lift = t === 1 ? -0.004 : 0.002;
          p.x += sign * Math.cos(u * TAU) * lift;
          p.y += Math.sin(u * TAU) * lift;
        }
        return p;
      },
    });
  }
  for (let i = 0; i < 4; i++) {
    binding({
      steps: 7,
      radius: 0.0024,
      color: welt,
      path: (t) => back(0.124 + i * 0.0625, 0.19 + 0.75 * t),
    });
  }
  panel({
    rows: 4,
    cols: 12,
    point: (u, v) => {
      const p = back(0.557 + 0.39 * u, 0.55 + 0.26 * v);
      p.z -= 0.005 * Math.sin(Math.PI * v);
      return p;
    },
    color: (_, v) => (v === 0 || v === 1 ? edge : welt),
  });
  binding({ path: (t) => back(t, 0.95), radius: 0.003, steps: 32, color: lace });

  const mesh = finish(0.72, (p) => {
    // Flex the outer leather in toward the center, leaving room for
    // extended fingers on the back and the full ball inside the pocket.
    const front = MathUtils.smoothstep(p.z, catcher ? 0.005 : -0.004, catcher ? 0.1 : 0.058);
    const side = MathUtils.smoothstep(Math.abs(p.x), 0.035, 0.108);
    const tip = MathUtils.smoothstep(p.y, 0.155, catcher ? 0.23 : 0.256);
    const fold = Math.max(tip, side) * front;
    p.x *= 1 - (catcher ? 0.32 : 0.48) * fold;
    p.y -= (catcher ? 0.023 : 0.065) * tip * front;
    p.z += (catcher ? 0.055 : 0.081) * fold;
  });
  mesh.name = "fieldingGlove";
  return mesh;
}
