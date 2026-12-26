import type { Material, Texture, WebGLProgramParametersWithUniforms } from "three";
import { DoubleSide, MeshLambertMaterial, MeshStandardMaterial } from "three";

import { BESIDE, BROADER, BUILD_STEPS, ELBOWS, HEFT, RAISED } from "./builds";
import type { CrowdLibrary } from "./library";

/** One shader for every spectator: poses, body variety, clothing and accessories. */

/** Steps per metre that someone may move along their row. */
export const SHIFT_STEPS = 500;
const VERTEX_DECLARATIONS = /* glsl */ `
attribute vec4 rest;
attribute vec4 skin;
attribute vec4 heft;
attribute vec4 pose;
attribute vec4 gaze;
#ifdef WALKING
attribute vec4 spot;
#endif
uniform highp sampler2D people;
uniform highp sampler2D matrices;
uniform float bodyRow;
uniform vec3 neckAt;
uniform vec3 crownAt;
#ifdef FACES
attribute vec4 gape;
attribute vec4 purse;
attribute vec4 bend;
#endif
varying vec4 vRest;
varying vec2 vPlace;
varying vec4 vMark;
flat varying vec3 vShirt;
flat varying vec3 vTrim;
flat varying vec2 vWear;

vec4 personTexel(int id, int k) { return texelFetch(people, ivec2((id % 256) * 3 + k, id / 256), 0); }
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
float part = mod(rest.w, 32.0);
float level = floor(rest.w / 32.0) / 255.0;
float along = skin.w / 255.0;
vec3 p = rest.xyz / UNITS;
vec3 n = normal;
bool capped = mod(tone.w, 2.0) > 0.5;

// How they are built: slim or heavy all over, and how much of a belly.
float built = floor(tone.w / 4.0);
float girth = mod(built, ${BUILD_STEPS + 1}.0) * ${(2 / BUILD_STEPS).toFixed(6)} - 1.0;
float belly = floor(built / ${BUILD_STEPS + 1}.0) / ${BUILD_STEPS}.0;
p += (heft.xyz * girth + vec3(0.0, 0.0, heft.w * belly)) * ${HEFT};

bool shown = part > 15.5
  || (part < 8.5 && capped)
  || (part == 9.0 && mod(tone.w, 4.0) > 1.5)
  || part == floor(gaze.z);

#ifdef FACES
// How open and how round the mouth is, as moves of the photographed face.
float spoken = fract(gaze.z) * 64.0;
float open = floor(spoken) / 63.0, purseBy = max(0.0, fract(spoken) * 2.0 - 1.0) * step(1.0, spoken);
p += (gape.xyz * open * 0.7 + purse.xyz * purseBy) * GAPE;
n += bend.xyz * (girth + belly) * 0.5;
#endif
// A cap presses the hair beneath it flat.
if (capped && (part == 16.0 || part == 18.0)) p = mix(p, crownAt, 0.06 * level);

// Turn and reshape the head about the neck.
float head = skin.x == HEAD ? skin.z / 255.0 : (skin.y == HEAD ? 1.0 - skin.z / 255.0 : 0.0);
if (part < 9.5) head = 1.0;
if (head > 0.0) {
  vec3 q = (p - neckAt) * mix(vec3(1.0), vec3(worn.w, 0.96 + 0.09 * fract(worn.y * 7.7), 1.0), head);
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
// Nobody is built or sits quite like the photographed model: some are broader, and everyone leans
// and turns a little their own way from the ribs up. Whatever touches the chair or the legs stays
// where it is, and nobody leans back into their chair.
vec4 own = fract(worn.y * vec4(17.3, 29.9, 41.7, 53.1)) - 0.5;
float above = clamp((local.y - 0.78) * 2.2, 0.0, 1.2);
local.x *= 1.0 + (0.025 + 0.03 * own.x + ${BROADER} * girth) * (1.0 - head);
if (skin.x > 19.5 || (skin.x > 6.5 && skin.x < 13.5 && skin.x != 10.0))
  local.x += sign(local.x) * ${ELBOWS} * girth * (part > 15.5 ? along : 1.0)
    * smoothstep(${BESIDE.map((v) => v.toFixed(2)).join()}, abs(local.x))
    * (1.0 - smoothstep(${RAISED.map((v) => v.toFixed(2)).join()}, local.y));
#ifndef WALKING
float twist = own.y * 0.4 * min(above, 1.0), ct = cos(twist), st = sin(twist);
mat2 round_ = mat2(ct, -st, st, ct);
local.xz = round_ * local.xz;
localNormal.xz = round_ * localNormal.xz;
local.x += own.z * 0.1 * above;
local.z += (own.w + 0.5) * 0.07 * above;
#endif
#ifdef WALKING
seat = spot;
#endif
float cw = cos(seat.w), sw = sin(seat.w);
mat3 turnBody = mat3(cw, 0.0, -sw, 0.0, 1.0, 0.0, sw, 0.0, cw);
vec3 objectNormal = turnBody * localNormal;
vec3 stood = local * worn.z;
#ifdef WALKING
// Lean the stride along the stairs: feet follow the slope, everything above the hips stays level.
stood.y += gaze.w * stood.z * (1.0 - smoothstep(0.1, 0.85, stood.y));
#else
// The whole part is how far they have moved along the row; the fraction is a hop.
float moved = floor(gaze.w + 0.25);
stood.x += moved / ${SHIFT_STEPS}.0;
stood.y += gaze.w - moved;
#endif
vec3 crowdPosition = shown ? turnBody * stood + seat.xyz : seat.xyz;

vRest = vec4(rest.xyz / UNITS, level);
// Neighbours, knees and the row in front keep the light off everything below the shoulders.
float open_ = smoothstep(0.15, 1.15, local.y) * (1.0 - 0.3 * smoothstep(0.12, 0.3, abs(local.x)) * (1.0 - smoothstep(1.0, 1.25, local.y)));
#ifdef WALKING
open_ = 0.6 + 0.4 * open_;
#endif
// So does the chin, for the neck, but not where the neck meets the chest: that is another photograph.
float throat = rest.y / UNITS - neckAt.y;
if (part == 16.0) open_ *= 1.0 - 0.4 * smoothstep(-0.05, 0.03, throat) * (1.0 - smoothstep(0.04, 0.13, throat));
vMark = vec4(along, capped ? 1.0 : 0.0, part, open_);
vShirt = unpackColor(tone.x);
vTrim = unpackColor(tone.y);
vPlace = uv;
vWear = worn.xy;
if (part < 8.5 || part == 16.0) vShirt = unpackColor(tone.z);
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
varying vec4 vRest;
varying vec4 vMark;
varying vec2 vPlace;
flat varying vec3 vShirt;
flat varying vec3 vTrim;
flat varying vec2 vWear;
uniform sampler2D letters;
uniform mediump sampler2DArray faces;
uniform float person;
uniform float cloth;

float line(float d, float w) { return 1.0 - smoothstep(w, w + 0.004, abs(d)); }

// Eight square tiles per row, counted from the upper left of the canvas.
vec4 shirtPrint(vec2 p, float tile) {
  if (max(abs(p.x), abs(p.y)) > 0.49 || vMark.x > 0.02) return vec4(0.0);
  vec2 grid = vec2(8.0, float(textureSize(letters, 0).y) / 128.0);
  vec2 cell = vec2(mod(tile, 8.0), floor(tile / 8.0));
  vec2 uv = (cell + vec2(0.5 + p.x, 0.5 - p.y)) / grid;
  return texture2D(letters, vec2(uv.x, 1.0 - uv.y));
}

vec3 shirtColor(float kind) {
  float team = floor(mod(vWear.x, 100.0) / 10.0) - 1.0;
  float player = floor(vWear.x / 100.0) - 1.0;
  vec3 p = vRest.xyz;
  vec3 c = vShirt;
  bool front = p.z > 0.02;
  if (kind == 1.0 || kind == 6.0) {
    if (kind == 6.0) c = mix(c, vTrim, line(fract(p.x * 22.0) - 0.5, 0.05) * 0.8);
    if (front) c = mix(c, vTrim, line(abs(p.x) - 0.012, 0.0025) * step(vRest.w, 0.97));
    if (front) c = mix(c, vTrim, shirtPrint(vec2(p.x / 0.27, (vRest.w - 0.80) * 6.5), team).a);
    else if (player >= 0.0) {
      vec2 g = vec2(-p.x / 0.26, (vRest.w - 0.76) * 3.2);
      c = mix(c, vTrim, shirtPrint(g, 4.0 + player * 2.0 + team).a);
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
  } else if (kind == 5.0 || kind == 8.0) {
    if (kind == 8.0) {
      // Ribbed waistband and a contrast stripe across the pullover.
      c = mix(c, vTrim, 0.65 * line(vRest.w - 0.61, 0.018));
      if (vRest.w < 0.54) c *= 0.72 + 0.12 * sin(p.x * 360.0);
    }
    vec2 g = vec2(p.x, (vRest.w - 0.79) * 1.05);
    if (front && team >= 0.0) {
      vec4 logo = shirtPrint(g / 0.23, 2.0 + team);
      c = mix(c, logo.rgb, logo.a);
    }
    else if (front) c = mix(c, vTrim, (1.0 - smoothstep(0.044, 0.05, length(g))) * step(0.006, abs(g.y + 0.01)));
  }
  return c;
}

vec3 spectatorColor(out float gloss) {
  float part = floor(vMark.z + 0.5);
  gloss = 0.85;
  vec3 c;
  if (part > 15.5) {
    vec4 photo = texture(faces, vec3(vPlace, person));
    c = photo.rgb;
    float kind = mod(vWear.x, 10.0);
    if (part == 17.0) {
      // Another shirt on the same photographed folds. Kind 7 keeps the shirt they came in.
      float light = (dot(c, vec3(0.3, 0.6, 0.1)) + 0.025) / (cloth + 0.025);
      if (kind != 7.0) c = mix(c, shirtColor(kind) * clamp(light, 0.3, 1.7), photo.a);
      c *= 0.86 + 0.28 * fract(vWear.y * 7.31) * step(vRest.w, 0.5);
      // A few of the photographed shirts are hot pink, which catches the eye across the park.
      if (kind == 7.0) c.rb -= 0.8 * max(0.0, min(c.r, c.b) - c.g);
      // Washed and faded, some more than others.
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.08 + 0.3 * fract(vWear.y * 11.7));
    } else if (part == 16.0) {
      // Skin shines a little; the scalp is mostly hair, which must not look like a helmet.
      gloss = mix(0.6, 1.0, smoothstep(0.0, 0.5, vRest.w));
      c *= 0.86;
      // The brim shades the forehead and eyes.
      c *= 1.0 - 0.45 * vMark.y * step(0.0, vRest.z) * smoothstep(0.0, 0.35, vRest.w);
#ifdef FAR_CAP
      c = mix(c, vShirt, vMark.y * smoothstep(0.3, 0.6, vRest.w));
#endif
    }
#ifdef STRANDS
    else if (photo.a < 0.45) discard;
#endif
    // Cloth and skin reflect less of the light than their photographs suggest.
    return c * 0.72 * (0.3 + 0.7 * vMark.w);
  }
  if (part == 7.0) { c = vShirt; if (vRest.z > 0.05 && length(vec2(vRest.x, (vMark.x - 0.34) * 0.11)) < 0.02) c = mix(c, vTrim, 0.85);
  } else if (part == 8.0) c = vShirt * (gl_FrontFacing ? 0.72 : 0.3);
  else if (part == 9.0) { c = vec3(0.012); gloss = 0.12; }
  else if (part == 10.0) { c = mix(vec3(0.75), vec3(0.45, 0.04, 0.05), step(0.5, fract(vWear.y * 3.7))); gloss = 0.4; }
  else if (part == 11.0) { c = vec3(0.02); gloss = 0.1; }
  else if (part == 12.0) c = vec3(0.55, 0.27, 0.1);
  else if (part == 13.0) c = mix(vec3(0.7, 0.55, 0.08), vShirt, 0.5);
  else c = vec3(0.6, 0.42, 0.05);
  return c * 0.58 * (0.3 + 0.7 * vMark.w);
}
`;

export interface CrowdMaterialOptions {
  library: CrowdLibrary;
  people: Texture;
  letters: Texture;
  body: number;
  level: number;
  rich: boolean;
  walking?: boolean;
  /** Share of the park's light that reaches the stands. */
  light: number;
}

export const createCrowdMaterial = (o: CrowdMaterialOptions): Material => {
  const material = o.rich ? new MeshStandardMaterial() : new MeshLambertMaterial();
  material.color.setScalar(o.light);
  const { library, body, level } = o;
  const defines: Record<string, string> = {
    UNITS: library.header.unitsPerMetre.toFixed(1),
    HEAD: library.header.headBones[1].toFixed(1),
    GAPE: library.header.gape.toFixed(3),
  };
  const strands = level < 2 && library.bodies[body]!.strands;
  if (level < 2) defines.TWO_BONES = defines.FACES = "";
  else defines.FAR_CAP = "";
  if (strands) {
    defines.STRANDS = "";
    // Loose hair is made of single sheets, seen from both sides.
    material.side = DoubleSide;
  }
  defines.USE_UV = "";
  if (o.walking) defines.WALKING = "";
  const flags = `${level < 2}${strands}${Boolean(o.walking)}`;
  material.defines = { ...material.defines, ...defines };
  material.customProgramCacheKey = () => `crowd-${flags}`;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.people = { value: o.people };
    shader.uniforms.matrices = { value: library.matrices };
    shader.uniforms.letters = { value: o.letters };
    shader.uniforms.bodyRow = { value: body * library.poseCount };
    shader.uniforms.faces = { value: library.faces };
    shader.uniforms.person = { value: body };
    shader.uniforms.cloth = { value: library.bodies[body]!.cloth };
    shader.uniforms.crownAt = { value: library.bodies[body]!.crown };
    shader.uniforms.neckAt = { value: library.bodies[body]!.neck };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_DECLARATIONS}`)
      .replace("#include <beginnormal_vertex>", VERTEX_MAIN)
      .replace("#include <begin_vertex>", "vec3 transformed = crowdPosition;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_DECLARATIONS}`)
      .replace(
        "#include <map_fragment>",
        "float gloss;\ndiffuseColor.rgb *= spectatorColor(gloss);",
      )
      .replace(
        "#include <normal_fragment_begin>",
        // Hair is lit as part of a round head, whichever side of a sheet is seen.
        "#include <normal_fragment_begin>\n#ifdef STRANDS\nif (vMark.z > 17.5) normal = normalize(vNormal);\n#endif",
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gloss;");
  };
  return material;
};
