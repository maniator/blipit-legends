import {
  type IUniform,
  type MeshStandardMaterial,
  ShaderChunk,
  type WebGLProgramParametersWithUniforms,
} from "three";

import { movesByItself } from "../finish/moving";

/**
 * Two materials dress a whole character, so one player costs two draw calls. Each vertex says
 * which texture its part wears (`sheet`), what color it is (`color`, `trim`) and where it sat in
 * the bind pose (`rest`), which is where seams, piping and stripes are drawn from.
 */
const VERTEX_HEAD = /* glsl */ `
attribute vec4 trim;
attribute vec4 rest;
attribute float sheet;
varying vec4 vTrim;
varying vec4 vRest;
varying float vSheet;
#ifdef LETTERED
attribute vec3 decal;
attribute float mark;
varying vec3 vDecal;
varying float vMark;
#endif
`;
const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vTrim = trim;
vRest = rest;
vSheet = sheet;
#ifdef LETTERED
vDecal = decal;
vMark = mark;
#endif
`;
const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vTrim;
varying vec4 vRest;
varying float vSheet;
`;
const BUMP_READ = "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0";

/** What sets one of the two materials apart, as pieces of its fragment shader. */
export interface Surface {
  name: string;
  uniforms: Record<string, IUniform>;
  /** Uniforms and varyings. */
  head: string;
  /** The same for the vertex shader, and what it works out once the bones are known. */
  vertex?: { head: string; body: string };
  /** Replaces three's direct lighting. */
  light: string;
  /** Works out `diffuseColor`, and whatever `rough` and `metal` read. */
  color: string;
  rough: string;
  metal: string;
  /** Declares `mapN`. */
  bumps: string;
  /** Further replacements, by the text they replace. */
  also?: readonly (readonly [find: string, put: string])[];
}

/**
 * Three turns its few shadow samples by a different angle in every pixel, which shows up close as
 * a woven grid on faces and arms. One angle for all gives a plain soft edge.
 */
const SHADOWS = ShaderChunk.shadowmap_pars_fragment.replaceAll(
  "interleavedGradientNoise( gl_FragCoord.xy ) * PI2",
  "0.7",
);
/** Fragment text with three's own code written out where it has to be changed. */
const spelled = (shader: string): string =>
  shader
    .replace("#include <normal_fragment_begin>", ShaderChunk.normal_fragment_begin)
    .replace("#include <shadowmap_pars_fragment>", SHADOWS);

export const applySurface = (material: MeshStandardMaterial, surface: Surface): void => {
  const { name, uniforms, head, light, color, rough, metal, bumps, vertex, also = [] } = surface;
  movesByItself(material);
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}${vertex?.head ?? ""}`)
      .replace("#include <begin_vertex>", `${VERTEX_BODY}${vertex?.body ?? ""}`);
    const fragment = spelled(shader.fragmentShader)
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}${head}`)
      .replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>\n${light}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        ShaderChunk.normal_fragment_maps.replace(BUMP_READ, bumps),
      )
      .replace("#include <color_fragment>", color)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = ${rough};`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = ${metal};`);
    shader.fragmentShader = also.reduce((text, [find, put]) => text.replace(find, put), fragment);
  };
  material.customProgramCacheKey = () => `broadcast-character-${name}`;
};
