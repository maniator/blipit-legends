import * as THREE from "three";

import type { StadiumQuality } from "./materials";

export interface CrowdFrame {
  time: number;
  anticipation: number;
  reaction: number;
  reducedMotion: boolean;
}

// The five pieces of each person share the same seat transform, so phases
// survive LOD and density changes without per-instance state or random draws.
const declarations = /* glsl */ `
uniform vec4 crowdFrame;
attribute vec2 crowdBody;
attribute vec3 crowdClap;
attribute vec3 crowdLift;
attribute vec3 crowdClapNormal;
attribute vec3 crowdLiftNormal;

vec3 moveSpectator(vec3 p, inout vec3 n) {
  if (crowdFrame.w == 0.0 || crowdBody.x == 0.0) return p;
  vec2 seat = instanceMatrix[3].xz;
  vec2 offset = seat - cameraPosition.xz;
  // Distant Low viewers need only the broad lean and changing silhouette.
  bool distant = crowdFrame.w == 1.0 && dot(offset, offset) > 2500.0;
  if (distant && crowdFrame.y == 0.0 && crowdFrame.z == 0.0) return p;
  float seed = fract(dot(seat, vec2(0.37, 0.93)) + seat.x * seat.y * 0.113);
  float style = fract(seed * 23.71);
  float t = crowdFrame.x;
  float breath = distant ? 0.0 : sin(t * (0.94 + style) + seed * 6.283);
  float concern = max(0.0, -crowdFrame.z);
  float focus = crowdFrame.y * (0.62 + 0.38 * seed);
  float bend = 0.025 * breath + 0.19 * focus + concern * (0.18 + 0.2 * seed);
  float sway = 0.032 * breath + concern * (style - 0.5) * 0.2;
  if (!distant && p.y > 1.035) {
    // Glances narrow as fans focus on the pitch. Hair and eyes turn with the head.
    float gaze = (0.16 * breath + 0.17 * (seed - 0.5)) * (1.0 - focus);
    float angle = gaze * smoothstep(1.035, 1.14, p.y);
    p.xz += angle * vec2(p.z, -p.x);
    n.xz += angle * vec2(n.z, -n.x);
  }
  float rise = 0.0;
  float rest = abs(crowdBody.y);
  if (crowdFrame.z > 0.0) {
    // Vary onset, tempo and gesture across the section.
    float cheer = smoothstep(0.16 * seed, 0.36 + seed * 0.58, crowdFrame.z);
    float pulse = distant ? 0.5 : 0.5 + 0.5 * sin(t * (13.1 + 5.2 * seed) + style * 6.283);
    float up = step(0.59, style) * smoothstep(0.20, 0.93, cheer);
    float activeArm = style > 0.83 ? step(0.0, p.x * (seed - 0.5)) : 1.0;
    float pump = up * (0.84 + 0.16 * pulse) * activeArm;
    float clap = step(0.10, style) * smoothstep(0.0, 0.47, cheer) * (1.0 - pump) * activeArm;
    rest *= 1.0 - clap - pump;
    p += clap * crowdClap + pump * crowdLift;
    n += clap * crowdClapNormal + pump * crowdLiftNormal;
    p.x += crowdBody.y * clap * (0.117 * pulse);
    rise = up * (0.83 + 0.17 * breath);
    bend += 0.085 * cheer * (1.0 - rise);
    sway += 0.065 * breath * cheer;
  }
  // Small-angle rotations about the seated hips. Both hands, hair and face
  // follow the upper body. A short half-rise keeps the knees over the feet.
  // Arms at rest stay on the lap even when a disappointed fan leans forward.
  p.y += 0.05 * rest;
  vec2 tilt = vec2(sway, bend) * crowdBody.x * (1.0 - rest);
  vec3 above = p - vec3(0.0, 0.54, -0.035);
  p.xz += above.y * tilt;
  p.y -= dot(tilt, above.xz) + 0.5 * dot(tilt, tilt) * above.y;
  p.yz += crowdBody.x * vec2(0.29 * rise, 0.115 * rise * rise);
  n = vec3(n.x + tilt.x * n.y, n.y - dot(tilt, n.xz), n.z + tilt.y * n.y);
  return p;
}
`;

const finite = (n: number) => (Number.isFinite(n) ? n : 0);

/** A single shared uniform for all sectors. The presentation supplies the
 * absolute elapsed time, so a pause or replay seek needs no integration. */
export function createCrowdMotion() {
  const frame = new THREE.Vector4(0, 0, 0, 0);
  let quality = 2;
  let reduced = true;
  return {
    material(source: THREE.MeshStandardMaterial) {
      // The dugout reuses the seated model, but never the stands' animation.
      const material = source.clone();
      material.customProgramCacheKey = () => "stadium-crowd-v1";
      material.onBeforeCompile = (shader) => {
        shader.uniforms.crowdFrame = { value: frame };
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\n" + declarations)
          .replace(
            "#include <beginnormal_vertex>",
            "#include <beginnormal_vertex>\nvec3 crowdPosition = moveSpectator(position, objectNormal);",
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\ntransformed = crowdPosition;",
          );
      };
      return material;
    },
    setQuality(next: StadiumQuality) {
      quality = next === "low" ? 1 : 2;
      frame.w = reduced ? 0 : quality;
    },
    setCrowdFrame({ time, anticipation, reaction, reducedMotion }: CrowdFrame) {
      reduced = reducedMotion;
      frame.set(
        Math.max(0, finite(time)) / 1000,
        THREE.MathUtils.clamp(finite(anticipation), 0, 1),
        THREE.MathUtils.clamp(finite(reaction), -1, 1),
        reduced ? 0 : quality,
      );
    },
  };
}
