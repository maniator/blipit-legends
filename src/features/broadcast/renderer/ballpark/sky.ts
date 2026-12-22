import {
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector3,
} from "three";

import { UNDEVELOPED } from "../finish/filmCurve";
import type { TimeOfDay } from "../types";

export interface Atmosphere {
  /** Direction toward the main light. */
  sun: Vector3;
  sunColor: string;
  sunPower: number;
  zenith: string;
  horizon: string;
  /** Glow around the sun, or over the city at night. */
  glow: string;
  cloud: string;
  cloudCover: number;
  ground: string;
  /** Colour of the light that falls from the open sky into shade. */
  skyLight: string;
  skyFill: number;
  /** Light thrown back up by the ground, onto chins and under brims. */
  bounceColor: string;
  bounce: number;
  environment: number;
  fogColor: string;
  fogDensity: number;
  floodlights: number;
}

/**
 * Linear-light values are tuned for the curve in finish/filmCurve.ts: sunlit white comes
 * out just short of white.
 */
export const ATMOSPHERES: Record<TimeOfDay, Atmosphere> = {
  day: {
    sun: new Vector3(-0.62, 0.72, -0.16).normalize(),
    sunColor: "#fff0dc",
    sunPower: 7.2,
    zenith: "#1f58a8",
    horizon: "#9fc4e6",
    glow: "#fff3d6",
    cloud: "#ffffff",
    cloudCover: 0.36,
    ground: "#6c7a52",
    skyLight: "#b9d3f0",
    skyFill: 0.16,
    bounceColor: "#cdbfa8",
    bounce: 1.4,
    environment: 0.95,
    fogColor: "#b4cbdf",
    fogDensity: 0.0009,
    floodlights: 0,
  },
  sunset: {
    sun: new Vector3(-0.78, 0.36, 0.2).normalize(),
    sunColor: "#ffd2a1",
    sunPower: 6,
    zenith: "#5b88d0",
    horizon: "#c9b2b4",
    glow: "#ffa45c",
    cloud: "#ffcdb0",
    cloudCover: 0.46,
    ground: "#57553f",
    skyLight: "#b4c4e4",
    skyFill: 0.55,
    bounceColor: "#d9a884",
    bounce: 1,
    environment: 1.8,
    fogColor: "#b9a6a4",
    fogDensity: 0.0008,
    floodlights: 0.55,
  },
  night: {
    sun: new Vector3(-0.42, 0.86, -0.3).normalize(),
    sunColor: "#f3f6ff",
    sunPower: 5.6,
    zenith: "#050a18",
    horizon: "#1a2238",
    glow: "#3a3550",
    cloud: "#232a3e",
    cloudCover: 0.4,
    ground: "#2c3528",
    skyLight: "#5a6888",
    skyFill: 0.8,
    bounceColor: "#c9c4b4",
    bounce: 1.1,
    environment: 0.6,
    fogColor: "#141b2c",
    fogDensity: 0.0014,
    floodlights: 1,
  },
};

const FRAGMENT = /* glsl */ `
uniform sampler2D detailMap, photo;
uniform vec3 zenith, horizon, glow, cloud, earth, sun;
uniform float cover, night, time, disc, real;
varying vec3 vWay;
float puff(vec2 p) {
  float n = texture2D(detailMap, p).b * 0.55 + texture2D(detailMap, p * 2.3 + 0.4).b * 0.28;
  return n + texture2D(detailMap, p * 5.1 + 0.7).b * 0.17;
}
// The light that the film curve would turn into this colour.
${UNDEVELOPED}
void main() {
  vec3 d = normalize(vWay);
  float up = max(d.y, 0.0);
  vec3 color = mix(horizon, zenith, pow(up, 0.52));
  float near = max(dot(d, sun), 0.0);
  color += glow * (pow(near, 6.0) * 0.16 + pow(near, 60.0) * 0.35) * (1.0 - night);
  color += glow * exp(-up * 7.0) * 0.5 * night;
  color += vec3(1.0, 0.95, 0.85) * smoothstep(0.9994, 0.9998, near) * 12.0 * (1.0 - night) * disc;
  if (d.y > 0.02) {
    vec2 p = d.xz / (d.y + 0.16) * 0.085 + time * 0.00022;
    float n = puff(p);
    float amount = smoothstep(0.95 - cover, 1.2 - cover, n + 0.12) * smoothstep(0.02, 0.2, d.y);
    float lit = clamp(0.62 + (n - puff(p + sun.xz * 0.012)) * 3.2, 0.25, 1.15);
    color = mix(color, cloud * lit, amount * 0.86);
    vec2 cell = floor(d.xz / (d.y + 0.35) * 210.0);
    float star = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
    color += vec3(step(0.9975, star)) * (star - 0.997) * 90.0 * night * (1.0 - amount) * up;
  }
  if (real * disc > 0.5) {
    float round = atan(d.z, d.x) - atan(sun.z, sun.x);
    color = undeveloped(texture2D(photo, vec2(0.5 + round / 6.2831853, asin(up) / 1.5707963)).rgb);
    color = mix(earth, color, smoothstep(-0.01, 0.07, d.y));
  }
  color = mix(color, earth, 1.0 - smoothstep(-0.04, 0.0, d.y));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** `photo` is the sky that is seen. The light in the park always comes from the painted one. */
export const createSky = (
  detail: Texture,
  a: Atmosphere,
  night: boolean,
  photo: Texture | null,
): Mesh => {
  const color = (hex: string): Color => new Color(hex);
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      detailMap: { value: detail },
      zenith: { value: color(a.zenith) },
      horizon: { value: color(a.horizon) },
      glow: { value: color(a.glow) },
      cloud: { value: color(a.cloud) },
      earth: { value: color(a.fogColor) },
      sun: { value: a.sun },
      cover: { value: a.cloudCover },
      night: { value: night ? 1 : 0 },
      time: { value: 0 },
      disc: { value: 1 },
      photo: { value: photo },
      real: { value: photo ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: FRAGMENT,
  });
  const sky = new Mesh(new SphereGeometry(10, 32, 20), material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
};
