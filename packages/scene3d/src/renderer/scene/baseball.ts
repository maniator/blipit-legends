import type { WebGLProgramParametersWithUniforms } from "three";
import {
  BufferGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  MeshStandardMaterial,
  Vector3,
} from "three";

import type { Vec3 } from "../../field/geometry";
import { BALL_RADIUS } from "../../field/geometry";
import { seamDirection, seamPoint, STITCHES } from "../../field/seam";

/**
 * A baseball: rubbed white leather and one raised seam with red stitches. Nothing is downloaded.
 * Every corner knows how far along the seam it is and how far beside it, and the shader sews from
 * that, so the stitches stay sharp however close a camera gets.
 */

/** Corners between those of an icosahedron; enough for a round outline in a close-up. */
const DETAIL = 11;
/** Points of the seam tried first, before looking closer around the nearest. */
const COARSE = 80;

const nearestOnSeam = (p: Vec3): { along: number; aside: number; way: Vec3 } => {
  const off = (along: number): number => {
    const q = seamPoint(along);
    return (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
  };
  let along = 0;
  let least = Infinity;
  for (let i = 0; i < COARSE; i++) {
    const here = off(i / COARSE);
    if (here < least) [least, along] = [here, i / COARSE];
  }
  for (let step = 0.5 / COARSE; step > 1e-6; step /= 2)
    for (const next of [along - step, along + step]) {
      const here = off(next);
      if (here < least) [least, along] = [here, next];
    }
  const [q, way] = [seamPoint(along), seamDirection(along)];
  // Which of the two covers it is on: left or right of the seam, seen from outside.
  const left =
    (q[1] * way[2] - q[2] * way[1]) * p[0] +
    (q[2] * way[0] - q[0] * way[2]) * p[1] +
    (q[0] * way[1] - q[1] * way[0]) * p[2];
  const angle = 2 * Math.asin(Math.min(1, Math.sqrt(least) / 2));
  return { along: (along + 1) % 1, aside: Math.sign(left) * angle, way };
};

/** Length of the seam up to each of many points of it, so stitches come out evenly spaced. */
const lengths = ((): readonly number[] => {
  const sums = [0];
  let last = seamPoint(0);
  for (let i = 1; i <= 1024; i++) {
    const next = seamPoint(i / 1024);
    sums.push(sums[i - 1] + Math.hypot(next[0] - last[0], next[1] - last[1], next[2] - last[2]));
    last = next;
  }
  return sums.map((sum) => sum / sums[1024]);
})();
const evenly = (along: number): number => {
  const at = along * 1024;
  const i = Math.min(1023, Math.floor(at));
  return lengths[i] + (lengths[i + 1] - lengths[i]) * (at - i);
};

let shape: BufferGeometry | null = null;
/** Its `seam` attribute: stitches along the seam, and radians beside it. `way` is where the seam goes. */
export const baseballShape = (): BufferGeometry => {
  if (shape) return shape;
  const ball = new IcosahedronGeometry(1, DETAIL);
  const corners = ball.getAttribute("position");
  const known = new Map<string, { stitch: number; aside: number; way: Vec3 }>();
  const seam: number[] = [];
  const ways: number[] = [];
  for (let i = 0; i < corners.count; i++) {
    const p: Vec3 = [corners.getX(i), corners.getY(i), corners.getZ(i)];
    const key = p.map((v) => v.toFixed(5)).join();
    let at = known.get(key);
    if (!at) {
      const { along, aside, way } = nearestOnSeam(p);
      known.set(key, (at = { stitch: evenly(along) * STITCHES, aside, way }));
    }
    let { stitch } = at;
    // The seam closes on itself: a triangle across the join goes on counting.
    if (i % 3) {
      const first = seam[(i - (i % 3)) * 2];
      stitch += Math.round((first - stitch) / STITCHES) * STITCHES;
    }
    seam.push(stitch, at.aside);
    ways.push(...at.way);
  }
  shape = new BufferGeometry();
  shape.setAttribute(
    "position",
    new Float32BufferAttribute(
      corners.array.map((v) => v * BALL_RADIUS),
      3,
    ),
  );
  shape.setAttribute("normal", new Float32BufferAttribute(corners.array.slice(), 3));
  shape.setAttribute("seam", new Float32BufferAttribute(seam, 2));
  shape.setAttribute("way", new Float32BufferAttribute(ways, 3));
  ball.dispose();
  return shape;
};

const VARYINGS = /* glsl */ `
varying vec2 vSeam;
varying vec3 vCover;
varying vec2 vBlur;
`;

const SEWING = /* glsl */ `
${VARYINGS}
// How much of a stretch from a to b a spot of this width covers.
float within(float a, float b, float x, float width) {
  return clamp((x - a) / width + 0.5, 0.0, 1.0) * clamp((b - x) / width + 0.5, 0.0, 1.0);
}
float grain(vec3 p) {
  return sin(p.x * 91.0 + sin(p.y * 67.0) * 2.0) * sin(p.y * 83.0 + sin(p.z * 71.0) * 2.0) *
    sin(p.z * 97.0 + sin(p.x * 59.0) * 2.0);
}
// Each stitch is a V: on both sides the thread runs from a hole back to the middle of the seam.
float threadOf(vec2 seam, vec2 width) {
  float side = abs(seam.y);
  float along = fract(seam.x + side * 5.5) - 0.5;
  float thread = mix(within(-0.24, 0.24, along, max(0.12, width.x)), 0.48, smoothstep(0.5, 1.2, width.x));
  return thread * within(0.012, 0.118, side, width.y);
}
vec3 bumped(vec3 at, vec3 n, float height) {
  vec3 dx = dFdx(at), dy = dFdy(at);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(det) * n - slope);
}
`;

/** How far each spot moves past the seam, and along it, while the shutter is open. */
const BLUR = /* glsl */ `
vec3 moved = cross(smear, normal);
vBlur = vec2(dot(moved, way) * ${(STITCHES / 12).toFixed(1)}, dot(moved, cross(normal, way)));`;

/** The turn a ball makes while the shutter is open: its axis, seen by the ball, times radians. */
export interface Smear {
  value: Vector3;
}

function sew(this: MeshStandardMaterial, shader: WebGLProgramParametersWithUniforms): void {
  shader.uniforms.smear = this.userData.smear as Smear;
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>\nattribute vec2 seam;\nattribute vec3 way;\nuniform vec3 smear;${VARYINGS}`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>\nvSeam = seam; vCover = normal;${BLUR}`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${SEWING}`)
    .replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      vec2 seamWidth = max(fwidth(vSeam), vec2(1e-4)) + abs(vBlur);
      // Too small to see, or a blur, there is nothing left to feel.
      float felt = (1.0 - smoothstep(0.02, 0.07, seamWidth.y)) *
        (1.0 - smoothstep(0.25, 0.7, seamWidth.x)) * smoothstep(0.15, 0.5, dot(normalize(vNormal), normalize(vViewPosition)));
      float side = abs(vSeam.y);
      float thread = threadOf(vSeam, seamWidth);
      float leather = grain(vCover * 1.7);
      diffuseColor.rgb *= 1.0 - 0.025 * smoothstep(-0.1, 0.5, leather);
      // The two covers meet in a dark line, and dirt gathers beside the thread.
      diffuseColor.rgb *= 1.0 - 0.45 * felt * within(-0.012, 0.012, vSeam.y, max(0.012, seamWidth.y));
      diffuseColor.rgb *= 1.0 - 0.14 * felt * within(-0.14, 0.14, vSeam.y, max(0.05, seamWidth.y));
      // Run together, thread and leather would look as good as white: keep the seam in sight.
      float mixed = smoothstep(0.02, 0.09, seamWidth.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.012, 0.022), min(1.0, thread * (1.0 + 1.1 * mixed)));`,
    )
    .replace(
      "#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, thread);",
    )
    .replace(
      "#include <normal_fragment_maps>",
      /* glsl */ `#include <normal_fragment_maps>
      float ridge = 0.0009 * exp(-pow((side - 0.055) / 0.045, 2.0)) + 0.00045 * thread + 0.000006 * grain(vCover * 1.6);
      if (felt > 0.0) normal = normalize(mix(normal, bumped(-vViewPosition, normal, ridge), felt));`,
    )
    .replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;",
    );
}

export const baseballMaterial = (): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    color: "#bfb7a7",
    emissive: "#ffffff",
    roughness: 0.55,
  });
  material.userData.smear = { value: new Vector3() } satisfies Smear;
  material.onBeforeCompile = sew;
  return material;
};
