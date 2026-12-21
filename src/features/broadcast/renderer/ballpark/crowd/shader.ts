import type { Material, Texture, WebGLProgramParametersWithUniforms } from "three";
import { MeshLambertMaterial, MeshStandardMaterial } from "three";

import type { CrowdLibrary } from "./library";

/** One shader for every spectator: poses, body variety, clothing and accessories. */

const VERTEX_DECLARATIONS = /* glsl */ `
attribute vec4 rest;
attribute vec4 facing;
attribute vec4 skin;
attribute vec4 pose;
attribute vec4 gaze;
#ifdef WALKING
attribute vec4 spot;
#endif
uniform highp sampler2D people;
uniform highp sampler2D matrices;
uniform float bodyRow;
uniform vec3 neckAt;
varying vec4 vRest;
varying vec4 vMark;
flat varying vec3 vShirt;
flat varying vec3 vTrim;
flat varying vec3 vLegs;
flat varying vec3 vSkin;
flat varying vec4 vWear;

vec4 personTexel(int id, int k) { return texelFetch(people, ivec2((id % 256) * 5 + k, id / 256), 0); }
vec3 unpackColor(float c) {
  vec3 srgb = vec3(floor(c / 65536.0), floor(mod(c, 65536.0) / 256.0), mod(c, 256.0)) / 255.0;
  return pow(srgb, vec3(2.2));
}
mat3x4 boneAt(float row, float bone) {
  int x = int(bone) * 3, y = int(row);
  return mat3x4(texelFetch(matrices, ivec2(x, y), 0), texelFetch(matrices, ivec2(x + 1, y), 0), texelFetch(matrices, ivec2(x + 2, y), 0));
}
mat3x4 posed(float bone) {
  mat3x4 a = boneAt(bodyRow + pose.y, bone);
  if (pose.w <= 0.0) return a;
  mat3x4 b = boneAt(bodyRow + pose.z, bone);
  return a * (1.0 - pose.w) + b * pose.w;
}
`;

const VERTEX_MAIN = /* glsl */ `
int id = int(pose.x);
vec4 seat = personTexel(id, 0);
vec4 tone = personTexel(id, 1);
vec4 worn = personTexel(id, 2);
vec4 build = personTexel(id, 3);
vec4 extra = personTexel(id, 4);
float part = mod(rest.w, 32.0);
float level = floor(rest.w / 32.0) / 255.0;
float along = skin.w / 255.0;
vec3 p = rest.xyz / UNITS;
vec3 n = facing.xyz;
bool capped = mod(extra.y, 2.0) > 0.5;

bool shown = part < 3.5
  || (part < 6.5 && (part - 4.0 == worn.w || LONE_HAIR))
  || (part > 6.5 && part < 8.5 && capped)
  || (part == 9.0 && extra.y > 1.5)
  || part == gaze.z || part == 14.0;

if (part < 0.5) p += n * build.w * smoothstep(0.1, 0.2, level);
if (part > 3.5 && part < 6.5 && capped) p -= n * 0.024 * smoothstep(-0.1, 0.35, n.y);

// Turn and reshape the head about the neck.
float head = skin.x == HEAD ? skin.z / 255.0 : (skin.y == HEAD ? 1.0 - skin.z / 255.0 : 0.0);
if (part > 3.5 && part < 9.5) head = 1.0;
if (head > 0.0) {
  vec3 q = (p - neckAt) * mix(vec3(1.0), vec3(build.y, build.z, mix(1.0, build.z, 0.5)), head);
  float cy = cos(gaze.x * head), sy = sin(gaze.x * head), cx = cos(gaze.y * head), sx = sin(gaze.y * head);
  mat3 tilt = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
  mat3 turnHead = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  p = neckAt + turnHead * (tilt * q);
  n = turnHead * (tilt * n);
}

mat3x4 bone = posed(skin.x);
#ifdef TWO_BONES
if (skin.z < 254.0) bone = bone * (skin.z / 255.0) + posed(skin.y) * (1.0 - skin.z / 255.0);
#endif
vec3 local = vec4(p, 1.0) * bone;
vec3 localNormal = vec4(n, 0.0) * bone;
#ifdef WALKING
seat = spot;
#endif
float cw = cos(seat.w), sw = sin(seat.w);
mat3 turnBody = mat3(cw, 0.0, -sw, 0.0, 1.0, 0.0, sw, 0.0, cw);
vec3 objectNormal = turnBody * localNormal;
vec3 crowdPosition = shown ? turnBody * (local * build.x) + seat.xyz + vec3(0.0, gaze.w, 0.0) : seat.xyz;

vRest = vec4(rest.xyz / UNITS, level);
vMark = vec4(along, facing.w, part, smoothstep(-0.1, 0.75, local.y));
vShirt = unpackColor(tone.x);
vTrim = unpackColor(tone.y);
vLegs = unpackColor(tone.z);
vSkin = unpackColor(tone.w);
vWear = vec4(worn.x, worn.y, worn.z, extra.x);
if (part > 3.5 && part < 6.5) vShirt = unpackColor(LONE_HAIR && capped ? extra.w : extra.z);
if (part > 6.5 && part < 8.5) vShirt = unpackColor(extra.w);
if (part == 1.0) vTrim = unpackColor(extra.z);
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
varying vec4 vRest;
varying vec4 vMark;
flat varying vec3 vShirt;
flat varying vec3 vTrim;
flat varying vec3 vLegs;
flat varying vec3 vSkin;
flat varying vec4 vWear;
uniform sampler2D detailMap;

float line(float d, float w) { return 1.0 - smoothstep(w, w + 0.004, abs(d)); }

vec3 shirtColor(float kind) {
  vec3 p = vRest.xyz;
  vec3 c = vShirt;
  bool front = p.z > 0.02;
  if (kind == 1.0 || kind == 6.0) {
    if (kind == 6.0) c = mix(c, vTrim, line(fract(p.x * 22.0) - 0.5, 0.05) * 0.8);
    if (front) c = mix(c, vTrim, line(abs(p.x) - 0.012, 0.0025) * step(vRest.w, 0.97));
    // Lettering across the chest and a number on the back, as they read from a few rows away.
    float row = (vRest.w - 0.80) * 14.0;
    if (abs(p.x) < 0.135 && abs(row) < 0.5 && vMark.x < 0.02) {
      vec2 g = vec2(p.x * 42.0, row);
      float glyph = step(0.24, fract(g.x)) * step(0.3, fract(sin(floor(g.x) * 91.7 + floor(row * 3.0 + 9.0) * 17.3) * 437.5));
      if (front) c = mix(c, vTrim, glyph);
    }
    float back = (vRest.w - 0.74) * 5.2;
    if (!front && abs(p.x) < 0.1 && abs(back) < 0.5 && vMark.x < 0.02) {
      vec2 g = vec2(abs(p.x) - 0.052, back);
      float ring = max(abs(g.x) / 0.04, abs(g.y) / 0.5);
      c = mix(c, vTrim, step(0.55, ring) * step(ring, 1.0));
    }
  } else if (kind == 2.0) {
    c = mix(c, vTrim, step(0.5, fract(p.y * 9.0)));
  } else if (kind == 3.0) {
    float a = step(0.5, fract(p.x * 9.0)), b = step(0.5, fract(p.y * 9.0));
    c = mix(c, vTrim, 0.32 * (a + b)) * (0.86 + 0.14 * line(fract(p.x * 9.0) - 0.25, 0.04));
  } else if (kind == 4.0) {
    if (front) c = mix(c, vec3(0.05), line(p.x, 0.004));
    if (front) c *= 1.0 - 0.25 * line(vRest.w - 0.63, 0.006) * step(0.04, abs(p.x)) * step(abs(p.x), 0.13);
    c = mix(c, vTrim, step(vRest.w, 0.535) * 0.6);
  } else if (kind == 5.0) {
    vec2 g = vec2(p.x, (vRest.w - 0.79) * 0.62);
    if (front) c = mix(c, vTrim, (1.0 - smoothstep(0.052, 0.058, length(g))) * step(0.02, abs(length(g) - 0.034)));
  }
  return c;
}

vec3 spectatorColor(out float gloss) {
  float part = floor(vMark.z + 0.5);
  float along = vMark.x;
  gloss = 0.85;
  vec3 c;
  if (part == 0.0) {
    if (vRest.w >= 0.5) {
      c = shirtColor(vWear.x);
      if (vWear.x == 1.0) c = mix(c, vTrim, line(along - vWear.y + 0.03, 0.018) * step(0.05, along));
      c = mix(c, c * 0.72, step(0.972, vRest.w));
      if (along > vWear.y) c = vSkin;
    } else {
      c = vLegs * (0.9 + 0.22 * smoothstep(0.55, 0.2, along) * step(0.0, vRest.z));
      if (along > vWear.z) c = vSkin;
      if (vRest.w < 0.155 && vWear.z < 0.8) c = vec3(0.78);
      float shoe = fract(vWear.w * 7.31);
      if (vRest.w < 0.088) c = vRest.w < 0.022 ? vec3(0.75) : shoe < 0.45 ? vec3(0.72) : shoe < 0.75 ? vec3(0.04) : vec3(0.16, 0.09, 0.05);
    }
    if (c != vSkin) {
      // Soft folds, deeper where cloth gathers.
      float fold = texture2D(detailMap, vRest.xy * vec2(1.7, 0.9) + vWear.w).b * 0.6 + texture2D(detailMap, vRest.zy * vec2(2.3, 1.3)).b * 0.4;
      c *= 0.72 + 0.56 * fold;
    } else gloss = 0.6;
  } else if (part == 1.0) {
    float beard = floor(vWear.w) / 100.0;
    c = mix(vSkin, vTrim * 0.7, clamp(along * beard, 0.0, 0.92));
    c.r *= 1.0 + 0.06 * (1.0 - vMark.y);
    gloss = 0.55;
  } else if (part == 2.0) { c = vSkin; gloss = 0.6;
  } else if (part == 3.0) { c = vec3(0.72); gloss = 0.15;
  } else if (part < 6.5) { c = vShirt * (0.8 + 0.4 * texture2D(detailMap, vec2(atan(vRest.x, vRest.z) * 2.2, vRest.y * 0.6)).r); gloss = 0.62;
  } else if (part == 7.0) { c = vShirt; if (vRest.z > 0.06 && abs(vRest.x) < 0.028 && vMark.x < 0.5) c = mix(c, vTrim, 0.85);
  } else if (part == 8.0) c = vShirt * 0.8;
  else if (part == 9.0) { c = vec3(0.012); gloss = 0.12; }
  else if (part == 10.0) { c = mix(vec3(0.75), vec3(0.45, 0.04, 0.05), step(0.5, fract(vWear.w * 3.7))); gloss = 0.4; }
  else if (part == 11.0) { c = vec3(0.02); gloss = 0.1; }
  else if (part == 12.0) c = vec3(0.55, 0.27, 0.1);
  else if (part == 13.0) c = mix(vec3(0.7, 0.55, 0.08), vShirt, 0.5);
  else c = vec3(0.6, 0.42, 0.05);
  return c * vMark.y * (0.42 + 0.58 * vMark.w);
}
`;

export interface CrowdMaterialOptions {
  library: CrowdLibrary;
  people: Texture;
  detail: Texture;
  body: number;
  level: number;
  rich: boolean;
  walking?: boolean;
}

export const createCrowdMaterial = (o: CrowdMaterialOptions): Material => {
  const material = o.rich ? new MeshStandardMaterial() : new MeshLambertMaterial();
  const { library, body, level } = o;
  const defines: Record<string, string> = {
    UNITS: library.header.unitsPerMetre.toFixed(1),
    HEAD: library.header.headBones[1].toFixed(1),
    LONE_HAIR: String(level === 3),
  };
  if (level < 2) defines.TWO_BONES = "";
  if (o.walking) defines.WALKING = "";
  const flags = `${level < 2}${level === 3}${Boolean(o.walking)}`;
  material.defines = { ...material.defines, ...defines };
  material.customProgramCacheKey = () => `crowd-${flags}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.people = { value: o.people };
    shader.uniforms.matrices = { value: library.matrices };
    shader.uniforms.detailMap = { value: o.detail };
    shader.uniforms.bodyRow = { value: body * library.poseCount };
    shader.uniforms.neckAt = { value: library.bodies[body]!.neck };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_DECLARATIONS}`)
      .replace("#include <beginnormal_vertex>", VERTEX_MAIN)
      .replace("#include <begin_vertex>", "vec3 transformed = crowdPosition;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_DECLARATIONS}`)
      .replace("#include <map_fragment>", "float gloss;\ndiffuseColor.rgb = spectatorColor(gloss);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gloss;");
  };
  return material;
};
