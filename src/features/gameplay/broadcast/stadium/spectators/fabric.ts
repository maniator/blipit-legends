import * as THREE from "three";

import { visualNoise } from "../materials";
import type { FanStyle } from "./fan";
import { createFanTexture } from "./personTexture";

const clothing = [
  0x334256, 0xf2ead9, 0x4f8794, 0xb49573, 0x776586, 0xcd8875, 0xb8c6c8, 0x82866b, 0x4c5556,
  0xdfb459, 0x293958,
];
const skin = [
  0x8e593e, 0xd49069, 0xf1c49e, 0xc38666, 0xb77855, 0x654231, 0xe8ad88, 0xf1c6ad, 0xa56246,
];
const hair = [0x2d201a, 0x231c19, 0x422e28, 0x925538, 0xa57a4d, 0xd0a969, 0x593724, 0x251f20];
const denim = [0x334960, 0x36383a, 0x2d4053, 0x70869a, 0x466282];
const twill = [0xd0b796, 0x34455b, 0x778585, 0x978464, 0x5b5a56];
const shoes = [0xeae4dc, 0x282729, 0x283548, 0x824539, 0xd0cec8];
const gray = [0xbdb4aa, 0x8e8a83, 0xd9d3ce, 0x74716c];

function shade(values: number[], id: number, salt: number) {
  return values[Math.floor(visualNoise(id, salt) * values.length)];
}

/** Each seated instance needs only a palette address and a motion track.
 * All 14 joints of a pose occupy a contiguous row, stored as affine rows. */
const declarations = /* glsl */ `
uniform highp sampler2D fanBones;
uniform highp sampler2D fanPalette;
uniform vec3 fanHome;
uniform vec3 fanAway;
attribute vec2 fanAddress;
attribute float fanJoint;
attribute vec2 fanBlend;
attribute float fanTint;
vec3 fanColor() {
  vec4 swatch = texelFetch(fanPalette, ivec2(int(fanTint),int(fanAddress.y)),0);
  vec3 team = swatch.a > 0.0 ? fanHome : fanAway;
  return mix(swatch.rgb, team, abs(swatch.a));
}
mat4 fanBone(float joint) {
  ivec2 coord = ivec2(int(joint)*3, int(fanAddress.x));
  return transpose(mat4(texelFetch(fanBones,coord,0),
     texelFetch(fanBones,coord+ivec2(1,0),0),
     texelFetch(fanBones,coord+ivec2(2,0),0),vec4(0.,0.,0.,1.)));
}
mat4 fanTransform() {
  mat4 pose = fanBone(fanJoint);
  if (fanBlend.y > 0.) {
    pose += (fanBone(fanBlend.x) - pose) * (fanBlend.y / 255.);
  }
  return pose;
}
`;

function texture(width: number, height: number) {
  const t = new THREE.DataTexture(
    new Float32Array(width * height * 4),
    width,
    height,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  t.needsUpdate = true;
  return t;
}

export function createFanFabric(tracks: number, seats: number) {
  const poses = texture(42, tracks);
  const palette = texture(8, Math.max(1, seats));
  const pixels = palette.image.data as Float32Array;
  const home = new THREE.Color(0x7b3047);
  const away = new THREE.Color(0x264675);
  const color = new THREE.Color();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: createFanTexture(),
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  material.name = "Ballpark apparel";
  material.customProgramCacheKey = () => "seated-spectators-2";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fanBones = { value: poses };
    shader.uniforms.fanPalette = { value: palette };
    shader.uniforms.fanHome = { value: home };
    shader.uniforms.fanAway = { value: away };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + declarations)
      .replace("#include <color_vertex>", "#include <color_vertex>\nvColor.rgb *= fanColor();")
      .replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\nmat4 fanPose = fanTransform();\nobjectNormal = mat3(fanPose)*objectNormal;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed = (fanPose*vec4(position,1.)).xyz;",
      );
  };
  function dress(row: number, style: FanStyle, id: number, uniform = false) {
    const team = style.team === "home" ? 1 : style.team === "away" ? -1 : 0;
    const casual = shade(clothing, id, 317);
    const jersey = style.shirt === "jersey";
    const white = !uniform && jersey && visualNoise(id, 441) < 0.38;
    const supporter = visualNoise(id, 703);
    const affinity = uniform
      ? 1
      : white
        ? 0.035
        : jersey
          ? 0.96
          : supporter < 0.43
            ? 0.8
            : supporter < 0.74
              ? 0.32
              : 0;
    const colors = [
      0xffffff,
      shade(skin, id, 35),
      shade(style.age === "senior" ? gray : hair, id, 36),
      white ? 0xf7f2e8 : casual,
      uniform ? 0xd6d9d8 : shade(style.pants === "shorts" ? twill : denim, id, 112),
      jersey && white ? 0x27364c : 0xeee9d9,
      team ? 0x30374a : shade(clothing, id, 72),
      uniform ? 0x242635 : shade(shoes, id, 71),
    ];
    for (let k = 0; k < colors.length; k++) {
      const offset = (row * 8 + k) * 4;
      color
        .setHex(colors[k])
        .multiplyScalar(k === 0 ? 1 : 0.86 + 0.19 * visualNoise(id, 100 + k))
        .toArray(pixels, offset);
      pixels[offset + 3] = team * (k === 3 ? affinity : k === 6 ? 1 : 0);
    }
  }
  return {
    material,
    poses,
    dress,
    setTeams(colors?: readonly [string, string]) {
      if (!colors) return;
      if (/^#[a-f\d]{6}$/i.test(colors[0])) away.set(colors[0]);
      if (/^#[a-f\d]{6}$/i.test(colors[1])) home.set(colors[1]);
    },
    dispose() {
      // The stadium owns the material and its diffuse atlas.
      poses.dispose();
      palette.dispose();
    },
  };
}
