import type { WebGLRenderer } from "three";
import { CustomToneMapping, ShaderChunk } from "three";

/**
 * How light becomes picture. A broadcast camera answers in proportion to the light through the
 * middle of its range, so white cloth in the sun comes out white, and only bends near the top so
 * that the brightest folds keep some shape. Film curves made for cinema turn that white grey.
 */
const KNEE = 0.55;
/** Pulls light and shade apart around the tone of sunlit grass, as a camera's contrast does. */
const CONTRAST = 1.25;
const PIVOT = 0.18;
/** Multiplies light before the power, so that the pivot stays where it is. */
const GAIN = PIVOT ** (1 - CONTRAST);

const ROOM = 1 - KNEE;

/** One channel, light in and picture (still linear) out. The shader below does the same. */
export const develop = (light: number): number => {
  const deep = GAIN * Math.max(0, light) ** CONTRAST;
  return deep < KNEE ? deep : KNEE + ROOM * (1 - Math.exp((KNEE - deep) / ROOM));
};

const n = (value: number): string => value.toFixed(5);

const CURVE = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = ${n(GAIN)} * pow( max( color * toneMappingExposure, vec3( 0.0 ) ), vec3( ${n(CONTRAST)} ) );
  vec3 bent = ${n(KNEE)} + ${n(ROOM)} * ( 1.0 - exp( ( ${n(KNEE)} - color ) / ${n(ROOM)} ) );
  return mix( color, bent, step( vec3( ${n(KNEE)} ), color ) );
}`;

/** GLSL for the light that the curve would turn into a given picture, for photographed skies. */
export const UNDEVELOPED = /* glsl */ `
vec3 undeveloped(vec3 c) {
  c = clamp(c, 0.0, 0.985);
  vec3 bent = ${n(KNEE)} - ${n(ROOM)} * log(max(1.0 - (c - ${n(KNEE)}) / ${n(ROOM)}, 0.01));
  c = mix(c, bent, step(vec3(${n(KNEE)}), c));
  return pow(c / ${n(GAIN)}, vec3(${n(1 / CONTRAST)}));
}`;

const PLAIN = "vec3 CustomToneMapping( vec3 color ) { return color; }";

/** Makes the renderer develop with this curve. Call before any material is compiled. */
export const loadFilm = (renderer: WebGLRenderer): void => {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
    PLAIN,
    CURVE,
  );
  renderer.toneMapping = CustomToneMapping;
  renderer.toneMappingExposure = 1;
};
