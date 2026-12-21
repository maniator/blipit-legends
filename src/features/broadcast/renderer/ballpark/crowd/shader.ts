import type { Material, Texture, WebGLProgramParametersWithUniforms } from "three";
import { MeshLambertMaterial, MeshStandardMaterial } from "three";

import type { CrowdLibrary } from "./library";

/** One shader for every spectator: poses, body variety, clothing and accessories. */

const VERTEX_DECLARATIONS = /* glsl */ `
attribute vec4 rest;
attribute float crease;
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
uniform vec3 eyeAt;
uniform vec3 mouthAt;
varying vec4 vRest;
varying vec4 vMark;
flat varying vec3 vShirt;
flat varying vec3 vTrim;
flat varying vec3 vLegs;
flat varying vec3 vSkin;
flat varying vec4 vWear;
flat varying vec2 vMouth;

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
vec3 n = normal;
bool capped = mod(extra.y, 2.0) > 0.5;

bool shown = part < 3.5
  || (part < 6.5 && (part - 4.0 == worn.w || LONE_HAIR))
  || (part > 6.5 && part < 8.5 && capped)
  || (part == 9.0 && extra.y > 1.5)
  || part == floor(gaze.z) || part > 13.5;

if (part < 0.5) p += n * build.w * smoothstep(0.1, 0.2, level);
if (part > 3.5 && part < 6.5 && capped) p -= n * 0.024 * smoothstep(-0.1, 0.35, n.y);

// How open and how round the mouth is. Skin's level says how far it follows the jaw.
float spoken = fract(gaze.z) * 64.0;
vMouth = vec2(floor(spoken) / 63.0, fract(spoken));
#ifdef TWO_BONES
if (part == 1.0 || part == 15.0) {
  float size = eyeAt.x / 0.0295;
  vec3 lips = (p - mouthAt) / size;
  float near = exp(-dot(lips, lips) / 0.0011), purse = vMouth.y * 2.0 - 1.0;
  float swing = vMouth.x * level * 0.24, cs = cos(swing), sn = sin(swing);
  vec3 q = p - mouthAt - vec3(0.0, 0.045, -0.105) * size;
  p.yz += vec2(q.y * cs - q.z * sn, q.y * sn + q.z * cs) - q.yz;
  if (part == 1.0 && spoken >= 1.0) {
    p.x -= p.x * near * (purse > 0.0 ? 0.36 * purse : 0.16 * purse);
    p.z += near * size * (0.007 * max(purse, 0.0) - 0.002 * max(-purse, 0.0));
    p.y += near * size * (0.0045 * vMouth.x * (1.0 - level) + 0.0035 * max(-purse, 0.0));
    // Cheeks lift a little with a wide mouth and hollow with a round one.
    float cheeks = exp(-dot(lips.xy - vec2(sign(p.x) * 0.038, 0.03), lips.xy - vec2(sign(p.x) * 0.038, 0.03)) / 0.0004);
    p.z -= cheeks * size * 0.004 * purse * step(-0.05, lips.z);
  }
}
#endif

// Turn and reshape the head about the neck.
float head = skin.x == HEAD ? skin.z / 255.0 : (skin.y == HEAD ? 1.0 - skin.z / 255.0 : 0.0);
if ((part > 3.5 && part < 9.5) || part == 15.0) head = 1.0;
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
vec3 stood = local * build.x;
#ifdef WALKING
// Lean the stride along the stairs: feet follow the slope, everything above the hips stays level.
stood.y += gaze.w * stood.z * (1.0 - smoothstep(0.1, 0.85, stood.y));
#else
stood.y += gaze.w;
#endif
vec3 crowdPosition = shown ? turnBody * stood + seat.xyz : seat.xyz;

vRest = vec4(rest.xyz / UNITS, level);
vMark = vec4(along, crease, part, smoothstep(-0.1, 0.75, local.y));
vShirt = unpackColor(tone.x);
vTrim = unpackColor(tone.y);
vLegs = unpackColor(tone.z);
vSkin = unpackColor(tone.w) * vec3(0.90, 0.74, 0.64);
vWear = vec4(worn.x, worn.y, worn.z, extra.x);
if (part > 3.5 && part < 6.5) vShirt = unpackColor(LONE_HAIR && capped ? extra.w : extra.z);
if (part > 6.5 && part < 8.5) vShirt = unpackColor(extra.w);
if (part == 1.0) { vTrim = unpackColor(extra.z); vShirt = vec3(worn.w < 2.5 ? 1.0 : 0.0); }
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
varying vec4 vRest;
varying vec4 vMark;
flat varying vec3 vShirt;
flat varying vec3 vTrim;
flat varying vec3 vLegs;
flat varying vec3 vSkin;
flat varying vec4 vWear;
flat varying vec2 vMouth;
uniform sampler2D detailMap;
uniform sampler2D letters;
uniform vec3 eyeAt;
uniform vec3 mouthAt;

float line(float d, float w) { return 1.0 - smoothstep(w, w + 0.004, abs(d)); }

// The letters sheet holds the visitors' and home names above a row of numerals.
float lettering(vec2 p) {
  if (max(abs(p.x), abs(p.y)) > 0.5 || vMark.x > 0.02) return 0.0;
  float row = floor(vWear.x / 10.0) - 1.0;
  if (row < 0.0) return 0.0;
  return texture2D(letters, vec2(p.x + 0.5, 1.0 - (row + 0.5 - p.y) / 3.0)).r;
}
float numeral(vec2 p, float n) {
  if (max(abs(p.x), abs(p.y)) > 0.5 || vMark.x > 0.02) return 0.0;
  return texture2D(letters, vec2((n + p.x + 0.5) / 10.0, (p.y + 0.5) / 3.0)).r;
}

float folds(vec3 p) {
  float shift = vWear.w * 3.0;
  return texture2D(detailMap, vec2(p.x * 1.5 + p.y * 0.5, p.y * 0.8 - p.x * 0.35) + shift).b * 0.65 + texture2D(detailMap, vec2(p.z * 2.1, p.y * 1.2) + shift).b * 0.35;
}

vec3 shirtColor(float kind) {
  float team = floor(vWear.x / 10.0);
  vec3 p = vRest.xyz;
  vec3 c = vShirt;
  bool front = p.z > 0.02;
  if (kind == 1.0 || kind == 6.0) {
    if (kind == 6.0) c = mix(c, vTrim, line(fract(p.x * 22.0) - 0.5, 0.05) * 0.8);
    if (front) c = mix(c, vTrim, line(abs(p.x) - 0.012, 0.0025) * step(vRest.w, 0.97));
    // Lettering across the chest and a number on the back, as they read from a few rows away.
    if (front) c = mix(c, vTrim, lettering(vec2(p.x / 0.27, (vRest.w - 0.80) * 6.5)));
    else {
      float digit = floor(fract(vWear.w * 13.7) * 10.0), other = floor(fract(vWear.w * 5.3) * 10.0);
      vec2 g = vec2(-p.x / 0.11, (vRest.w - 0.735) * 4.4);
      c = mix(c, vTrim, max(numeral(g + vec2(0.5, 0.0), digit), numeral(g - vec2(0.5, 0.0), other)));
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
    vec2 g = vec2(p.x, (vRest.w - 0.79) * 1.05);
    if (front && team > 0.5) c = mix(c, vTrim, lettering(vec2(p.x / 0.24, (vRest.w - 0.79) * 5.0)));
    else if (front) c = mix(c, vTrim, (1.0 - smoothstep(0.044, 0.05, length(g))) * step(0.006, abs(g.y + 0.01)));
  }
  return c;
}

vec3 eyeColor(vec2 e) {
  float d = length(e);
  vec3 iris = mix(vec3(0.05, 0.022, 0.01), vec3(0.09, 0.16, 0.22), step(0.8, fract(vWear.w * 17.9)) * step(0.3, vSkin.r));
  vec3 c = mix(vec3(0.01), iris, smoothstep(0.0024, 0.0032, d));
  return mix(c, vec3(0.62, 0.58, 0.55), smoothstep(0.0055, 0.0068, d));
}

// Brows, lips and warmer cheeks, painted at full sharpness whatever the mesh.
vec3 face(vec3 skin) {
  float person = fract(vWear.w * 11.3), age = fract(vWear.w * 3.1);
  float size = eyeAt.x / 0.032;
  float lift = vMouth.x * 0.0025;
  vec2 e = vec2(abs(vRest.x) - eyeAt.x, vRest.y - eyeAt.y) / size;
  vec2 m = vec2(vRest.x, vRest.y - mouthAt.y) / size;
  // Corners of the mouth turn up, more on some people than others.
  m.y -= (4.0 + 7.0 * person) * m.x * m.x;
  vec3 c = skin;
  float cheek = 1.0 - smoothstep(0.008, 0.03, length(e - vec2(0.010, -0.034)));
  c *= mix(vec3(1.0), vec3(1.07, 0.87, 0.84), max(cheek, 1.0 - smoothstep(0.004, 0.02, length(vec2(m.x, m.y - 0.036)))) * 0.75);
  float arch = 0.0205 + 0.003 * person - 0.07 * e.x - 5.0 * e.x * e.x;
  float brow = (1.0 - smoothstep(0.0018, 0.0044, abs(e.y - arch - lift))) * (1.0 - smoothstep(0.016, 0.022, abs(e.x - 0.001)));
  c = mix(c, vTrim * 0.55, brow * (0.55 + 0.35 * person));
  float opening = length(e / vec2(0.0145, 0.0058));
  c = mix(c, eyeColor(e), 1.0 - smoothstep(0.9, 1.08, opening));
  float lid = (1.0 - smoothstep(0.0012, 0.0032, abs(e.y - 0.0068 + 16.0 * e.x * e.x))) * step(abs(e.x), 0.017);
  c *= 1.0 - 0.6 * lid;
  // Hairline, a little uneven, under whatever hair or cap sits above it.
  float line_ = 0.060 + 0.006 * person - 2.6 * max(0.0, abs(vRest.x) - 0.045) + 0.004 * sin(vRest.x * 160.0 + person * 9.0);
  c = mix(c, vTrim * 0.9, vShirt.r * smoothstep(line_, line_ + 0.006, (vRest.y - eyeAt.y) / size));
  float lips = 1.0 - smoothstep(0.7, 1.05, length(m / vec2(0.0235, 0.0088)));
  c = mix(c, c * vec3(0.86, 0.56, 0.54), lips * 0.85);
  float parting = (1.0 - smoothstep(0.0006, 0.0022, abs(m.y))) * (1.0 - smoothstep(0.018, 0.025, abs(m.x)));
#ifdef PAINTED_MOUTH
  // Too far away for real lips: a soft shadow between them that changes with the words.
  vec2 gape = vec2(0.021 - 0.010 * vMouth.y, 0.001 + 0.0085 * vMouth.x);
  float inside = 1.0 - smoothstep(0.35, 1.25, length((m + vec2(0.0, 0.6 * gape.y)) / gape));
  c = mix(c, c * vec3(0.34, 0.20, 0.19), inside * smoothstep(0.05, 0.35, vMouth.x));
#endif
  c *= 1.0 - 0.6 * parting;
  return c * (1.0 - 0.1 * age);
}

vec3 spectatorColor(out float gloss) {
  float part = floor(vMark.z + 0.5);
  float along = vMark.x;
  gloss = 0.85;
  vec3 c;
  if (part == 0.0) {
    if (vRest.w >= 0.5) {
      float kind = mod(vWear.x, 10.0);
      c = shirtColor(kind);
      if (kind == 1.0) c = mix(c, vTrim, line(along - vWear.y + 0.03, 0.018) * step(0.05, along));
      c = mix(c, c * 0.72, step(0.972, vRest.w));
      if (along > vWear.y) c = vSkin;
    } else {
      c = vLegs * (0.9 + 0.22 * (1.0 - smoothstep(0.2, 0.55, along)) * step(0.0, vRest.z));
      if (along > vWear.z) c = vSkin;
      if (vRest.w < 0.155 && vWear.z < 0.8) c = vec3(0.78);
      float shoe = fract(vWear.w * 7.31);
      if (vRest.w < 0.088) c = vRest.w < 0.022 ? vec3(0.75) : shoe < 0.45 ? vec3(0.72) : shoe < 0.75 ? vec3(0.04) : vec3(0.16, 0.09, 0.05);
    }
    if (c != vSkin) {
      // Folds, lit from above and deepest where cloth gathers: elbows, waist and behind the knees.
      float here = folds(vRest.xyz), above = folds(vRest.xyz + vec3(0.006, 0.014, 0.0));
      float gathers = exp(-pow((along - 0.5) * 7.0, 2.0)) * step(0.05, along) + exp(-pow((vRest.w - 0.56) * 14.0, 2.0)) * step(along, 0.05);
      c *= 0.80 + 0.40 * here + clamp((above - here) * (2.6 + 3.5 * gathers), -0.34, 0.24);
    } else gloss = 0.6;
  } else if (part == 1.0) {
    float beard = floor(vWear.w) / 100.0;
    c = mix(vSkin, vTrim * 0.7, clamp(along * beard, 0.0, 0.92));
    if (vRest.z > mouthAt.z - 0.083) c = face(c);
    gloss = 0.55;
  } else if (part == 2.0) { c = vSkin; gloss = 0.6;
  } else if (part == 3.0) {
    c = eyeColor(vec2(abs(vRest.x) - eyeAt.x, vRest.y - eyeAt.y) / (eyeAt.x / 0.032));
    gloss = 0.12;
  } else if (part < 6.5) { c = vShirt * (0.8 + 0.4 * texture2D(detailMap, vec2(atan(vRest.x, vRest.z) * 2.2, vRest.y * 0.6)).r); gloss = 0.62;
  } else if (part == 7.0) { c = vShirt; if (vRest.z > 0.05 && length(vec2(vRest.x, (along - 0.34) * 0.11)) < 0.02) c = mix(c, vTrim, 0.85);
  } else if (part == 8.0) c = vShirt * 0.8;
  else if (part == 9.0) { c = vec3(0.012); gloss = 0.12; }
  else if (part == 10.0) { c = mix(vec3(0.75), vec3(0.45, 0.04, 0.05), step(0.5, fract(vWear.w * 3.7))); gloss = 0.4; }
  else if (part == 11.0) { c = vec3(0.02); gloss = 0.1; }
  else if (part == 12.0) c = vec3(0.55, 0.27, 0.1);
  else if (part == 13.0) c = mix(vec3(0.7, 0.55, 0.08), vShirt, 0.5);
  else if (part == 14.0) c = vec3(0.6, 0.42, 0.05);
  else { c = mix(vec3(0.5, 0.06, 0.05), vec3(0.78, 0.74, 0.66), step(0.2, vMark.y)); gloss = 0.3; }
  // Cloth and skin reflect well under half of the light that hits them.
  return c * 0.62 * vMark.y * (0.4 + 0.6 * vMark.w);
}
`;

export interface CrowdMaterialOptions {
  library: CrowdLibrary;
  people: Texture;
  detail: Texture;
  letters: Texture;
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
  if (level === 1) defines.PAINTED_MOUTH = "";
  if (o.walking) defines.WALKING = "";
  const flags = `${Math.min(level, 3)}${Boolean(o.walking)}`;
  material.defines = { ...material.defines, ...defines };
  material.customProgramCacheKey = () => `crowd-${flags}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.people = { value: o.people };
    shader.uniforms.matrices = { value: library.matrices };
    shader.uniforms.detailMap = { value: o.detail };
    shader.uniforms.letters = { value: o.letters };
    shader.uniforms.bodyRow = { value: body * library.poseCount };
    shader.uniforms.eyeAt = { value: library.bodies[body]!.eye };
    shader.uniforms.mouthAt = { value: library.bodies[body]!.mouth };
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
