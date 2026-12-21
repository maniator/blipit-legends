import {
  Color,
  type IUniform,
  MeshStandardMaterial,
  type Texture,
  Vector2,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from "three";

import { DECAL_RECTS } from "./assemble";
import type { CharacterTextures } from "./assets";

/**
 * Both materials take their colors from the geometry (`color` and `trim`) and their detail from
 * one shared atlas, so every player reuses the same textures and the same two shader programs.
 */
const VERTEX_HEAD = /* glsl */ `
attribute vec4 trim;
varying vec4 vTrim;
#ifdef LETTERED
attribute vec3 decal;
varying vec3 vDecal;
#endif
`;
const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vTrim = trim;
#ifdef LETTERED
vDecal = decal;
#endif
`;
const FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D maskMap;
varying vec4 vTrim;
#ifdef LETTERED
uniform sampler2D decalMap;
uniform float lettered;
uniform vec4 decalRects[ ${DECAL_RECTS.length} ];
varying vec3 vDecal;
#endif
#ifdef SKIN
uniform vec3 hairColor;
uniform float stubble;
#endif
`;
const KIT_COLOR = /* glsl */ `
#include <color_fragment>
vec3 detail = texture2D( maskMap, vNormalMapUv ).rgb;
diffuseColor.rgb = mix( diffuseColor.rgb, vTrim.rgb, detail.g );
#ifdef LETTERED
{
  vec2 inside = step( abs( vDecal.xy ), vec2( 0.5 ) );
  vec4 area = decalRects[ int( vDecal.z + 0.5 ) ];
  vec2 at = area.xy + vec2( vDecal.x + 0.5, 0.5 - vDecal.y ) * area.zw;
  vec4 print = texture2D( decalMap, vec2( at.x, 1.0 - at.y ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, print.rgb, print.a * inside.x * inside.y * lettered );
}
#endif
diffuseColor.rgb *= detail.r;
`;
/** Atlas coordinate of the level between nose tip and ear lobe. */
const UPPER_FACE = 0.211;
/** Above this the atlas holds the neck and the limbs. */
const FACE_TOP = 0.42;
const SKIN_COLOR = /* glsl */ `
#include <color_fragment>
vec3 detail = texture2D( maskMap, vNormalMapUv ).rgb;
diffuseColor.rgb = mix( diffuseColor.rgb, vTrim.rgb, detail.g );
// The atlas runs up the face along y: below the nose hair is stubble, above it brows and lashes.
float upper = smoothstep( ${UPPER_FACE} - 0.004, ${UPPER_FACE} + 0.004, vNormalMapUv.y ) * step( vNormalMapUv.y, ${FACE_TOP} );
float brow = smoothstep( 0.12, 0.85, detail.b ) * 0.92;
float grown = smoothstep( 0.50, 0.92, detail.b ) * 0.9;
float hair = mix( max( grown, min( detail.b, 0.5 ) * 1.3 * stubble ), brow, upper );
diffuseColor.rgb = mix( diffuseColor.rgb, hairColor, hair );
diffuseColor.rgb *= detail.r;
`;

/**
 * Light travels under skin and comes out redder, so the edge of a shadow glows instead of going
 * straight to gray. Each channel wraps around the form by a different amount.
 */
const SKIN_LIGHT = /* glsl */ `
#undef RE_Direct
void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float facing = dot( geometryNormal, directLight.direction );
  vec3 wrap = vec3( 0.42, 0.16, 0.08 );
  vec3 soft = saturate( ( facing + wrap ) / ( ( 1.0 + wrap ) * ( 1.0 + wrap ) ) );
  reflectedLight.directDiffuse += max( soft - saturate( facing ), 0.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Skin
`;
/** Knit fibres stand off the surface: they catch light at grazing angles and soften its edge. */
const CLOTH_LIGHT = /* glsl */ `
#undef RE_Direct
void RE_Direct_Cloth( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float woven = smoothstep( 0.80, 0.90, material.roughness );
  float facing = saturate( dot( geometryNormal, directLight.direction ) );
  float rim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
  reflectedLight.directDiffuse += woven * rim * 0.35 * ( 0.25 + 0.75 * facing ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Cloth
`;

const patch = (
  material: MeshStandardMaterial,
  kind: "KIT" | "SKIN",
  uniforms: Record<string, IUniform>,
) => {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>\n${kind === "KIT" ? CLOTH_LIGHT : SKIN_LIGHT}`,
      )
      .replace("#include <color_fragment>", kind === "KIT" ? KIT_COLOR : SKIN_COLOR)
      .replace(
        "#include <roughnessmap_fragment>",
        `float roughnessFactor = ${kind === "KIT" ? "detail.b" : "clamp( vTrim.a + 0.10 - 0.30 * smoothstep( 0.35, 0.6, detail.g ) + 0.25 * ( 1.0 - detail.r ), 0.2, 1.0 )"};`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `float metalnessFactor = ${kind === "KIT" ? "vTrim.a" : "0.0"};`,
      );
  };
  material.customProgramCacheKey = () => `broadcast-character-${kind}`;
};

export const createKitMaterial = (
  textures: CharacterTextures,
  decals: Texture | null,
): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.kitNormal,
    normalScale: new Vector2(1.25, 1.25),
  });
  material.defines = { ...material.defines, LETTERED: "" };
  patch(material, "KIT", {
    maskMap: { value: textures.kitMask },
    decalMap: { value: decals ?? textures.kitMask },
    lettered: { value: decals ? 1 : 0 },
    decalRects: { value: DECAL_RECTS.map((r) => new Vector4().fromArray(r)) },
  });
  return material;
};

export const createSkinMaterial = (
  textures: CharacterTextures,
  hair: number,
  stubble: number,
): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.skinNormal,
    normalScale: new Vector2(1, 1),
  });
  material.defines = { ...material.defines, SKIN: "" };
  patch(material, "SKIN", {
    maskMap: { value: textures.skinMask },
    hairColor: { value: new Color(hair) },
    stubble: { value: stubble },
  });
  return material;
};
