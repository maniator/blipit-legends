import {
  Color,
  DoubleSide,
  type IUniform,
  MeshStandardMaterial,
  ShaderChunk,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from "three";

import { DECAL_RECTS } from "./assemble";
import type { CharacterTextures, Face } from "./assets";
import type { Identity } from "./identity";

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
varying vec3 vDecal;
#endif
`;
const VERTEX_BODY = /* glsl */ `
#include <begin_vertex>
vTrim = trim;
vRest = rest;
vSheet = sheet;
#ifdef LETTERED
vDecal = decal;
#endif
`;
const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vTrim;
varying vec4 vRest;
varying float vSheet;
#ifdef LETTERED
uniform sampler2D kitMask;
uniform sampler2D clothMap;
uniform sampler2D clothNormal;
uniform sampler2D decalMap;
uniform float lettered;
uniform vec3 beltColor;
uniform vec4 decalRects[ ${DECAL_RECTS.length} ];
varying vec3 vDecal;
#else
uniform sampler2D faceMap;
uniform sampler2D armMap;
uniform sampler2D armNormal;
uniform sampler2D beardMap;
uniform vec3 beard;
uniform vec3 beardColor;
uniform float tint;
#endif
`;

/** Sheets: 0 gear atlas, 1 jersey, 2 pants, 3 untextured. */
const KIT_COLOR = /* glsl */ `
#include <color_fragment>
vec3 detail = texture2D( kitMask, vNormalMapUv ).rgb;
vec3 weave = texture2D( clothMap, vNormalMapUv ).rgb;
float metal = vTrim.a;
if ( vSheet > 2.5 ) {
  detail = vec3( 1.0, 0.0, vTrim.a );
  metal = 0.0;
  // The six panels of a cap meet at stitched seams.
  float seam = min( abs( vRest.x ), min( abs( vRest.x * 0.5 + ( vRest.z - 0.045 ) * 0.866 ), abs( vRest.x * 0.5 - ( vRest.z - 0.045 ) * 0.866 ) ) );
  float crown = step( 1.765, vRest.y ) * step( vRest.z, 0.15 ) * step( 0.85, vTrim.a );
  detail.r -= 0.35 * crown * smoothstep( 0.0014, 0.0004, seam );
} else if ( vSheet > 0.5 ) {
  float trimmed;
  float edge = fwidth( vRest.x ) + 1e-5;
  if ( vSheet < 1.5 ) {
    float piping = vRest.z > 0.0 ? smoothstep( 0.0030 + edge, 0.0030, abs( abs( vRest.x ) - 0.022 ) ) : 0.0;
    float cuff = smoothstep( 0.0, 0.012, vRest.w - 0.70 ) * smoothstep( 0.0, 0.012, 0.77 - vRest.w );
    trimmed = max( piping, cuff );
  } else {
    float stripe = abs( vRest.z - mix( 0.018, 0.012, vRest.y ) );
    trimmed = smoothstep( 0.0060, 0.0045, stripe ) * step( 0.12, abs( vRest.x ) ) * step( vRest.y, 1.03 );
  }
  detail = vec3( weave.r * 1.4, trimmed, mix( 0.92, 0.42, max( weave.g, weave.b ) ) );
  metal = 0.0;
}
diffuseColor.rgb = mix( diffuseColor.rgb, vTrim.rgb, detail.g );
if ( vSheet > 1.5 && vSheet < 2.5 ) {
  diffuseColor.rgb = mix( diffuseColor.rgb, beltColor, weave.g );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.6, 0.61, 0.63 ), weave.b );
}
{
  vec2 inside = step( abs( vDecal.xy ), vec2( 0.5 ) );
  vec4 area = decalRects[ int( vDecal.z + 0.5 ) ];
  vec2 at = area.xy + vec2( vDecal.x + 0.5, 0.5 - vDecal.y ) * area.zw;
  vec4 print = texture2D( decalMap, vec2( at.x, 1.0 - at.y ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, print.rgb, print.a * inside.x * inside.y * lettered );
}
diffuseColor.rgb *= detail.r;
`;

/** Where the avatars' face maps keep the eyeball. */
const EYE = { left: 0.2, right: 0.35, top: 0.16 };
/** … and the inside of the mouth, which hardly any daylight reaches. */
const MOUTH = { right: 0.195, top: 0.38 };
/** The part of the face map that `beards.webp` covers, from its lower left corner. */
const JAW = { left: 0.25, bottom: 0.34, width: 0.5, height: 0.3 };
/** Sheets: 0 photo face, 1 arms and hands. */
const SKIN_COLOR = /* glsl */ `
vec3 photo = texture2D( faceMap, vNormalMapUv ).rgb * tint;
// The arm map is centered on one half, so it can take any skin tone.
vec3 flesh = texture2D( armMap, vNormalMapUv ).rgb * 2.0;
vec2 jaw = ( vNormalMapUv - vec2( ${JAW.left}, ${JAW.bottom} ) ) / vec2( ${JAW.width}, ${JAW.height} );
vec3 hairs = texture2D( beardMap, jaw ).rgb;
float rough = 0.55;
float gloss = 1.0;
if ( vSheet < 0.5 ) {
  diffuseColor.rgb = photo * vColor.rgb;
  vec2 within = step( abs( jaw - 0.5 ), vec2( 0.5 ) );
  float grown = min( dot( hairs, beard ), 1.0 ) * within.x * within.y;
  diffuseColor.rgb = mix( diffuseColor.rgb, beardColor, grown * 0.92 );
  rough += 0.2 * grown;
  rough -= 0.40 * step( ${EYE.left}, vNormalMapUv.x ) * step( vNormalMapUv.x, ${EYE.right} ) * step( vNormalMapUv.y, ${EYE.top} );
  float inside = step( vNormalMapUv.x, ${MOUTH.right} ) * step( vNormalMapUv.y, ${MOUTH.top} );
  diffuseColor.rgb *= 1.0 - 0.45 * inside;
  gloss = 1.0 - inside;
} else {
  float weight = dot( flesh, vec3( 0.333 ) );
  diffuseColor.rgb = vColor.rgb * mix( flesh, vec3( mix( 1.0, weight, 0.5 ) ), vTrim.a );
  rough = mix( rough, 0.72, vTrim.a );
}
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
  vec3 wrap = vec3( 0.18, 0.08, 0.05 );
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

/** The dark of the mouth must not mirror the sky. */
const SKIN_GLOSS = /* glsl */ `
#include <lights_physical_fragment>
material.specularColor *= gloss;
material.specularColorBlended *= gloss;
material.specularF90 *= gloss;
`;

const BUMP_READ = "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0";
/** Every sheet is read, whichever is used, so that neighbouring pixels agree on the mip level. */
const KIT_BUMPS = `vec3 mapN = vSheet > 2.5 ? vec3( 0.0, 0.0, 1.0 ) : mix( texture2D( normalMap, vNormalMapUv ), texture2D( clothNormal, vNormalMapUv ), step( 0.5, vSheet ) ).xyz * 2.0 - 1.0`;
const SKIN_BUMPS = `vec3 mapN = mix( texture2D( normalMap, vNormalMapUv ), texture2D( armNormal, vNormalMapUv ), step( 0.5, vSheet ) ).xyz * 2.0 - 1.0`;

const FACING = "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;";
/**
 * An arm across the chest pushes the cloth of the armpit through itself. Those folds keep the light
 * of the cloth around them; only sleeve ends and the collar show a real inside.
 */
const FOLDED = `float faceDirection = gl_FrontFacing || ( vSheet > 0.5 && vSheet < 2.5 && vRest.w < 0.6 && vRest.y < 1.46 ) ? 1.0 : - 1.0;`;

const patch = (
  material: MeshStandardMaterial,
  kind: "KIT" | "SKIN",
  uniforms: Record<string, IUniform>,
) => {
  const kit = kind === "KIT";
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>\n${kit ? CLOTH_LIGHT : SKIN_LIGHT}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        ShaderChunk.normal_fragment_maps.replace(BUMP_READ, kit ? KIT_BUMPS : SKIN_BUMPS),
      )
      .replace(
        "#include <normal_fragment_begin>",
        ShaderChunk.normal_fragment_begin.replace(FACING, kit ? FOLDED : FACING),
      )
      .replace("#include <lights_physical_fragment>", (chunk) => (kit ? chunk : SKIN_GLOSS))
      .replace("#include <color_fragment>", kit ? KIT_COLOR : SKIN_COLOR)
      .replace(
        "#include <roughnessmap_fragment>",
        `float roughnessFactor = ${kit ? "detail.b" : "rough"};`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `float metalnessFactor = ${kit ? "metal" : "0.0"};`,
      );
  };
  material.customProgramCacheKey = () => `broadcast-character-${kind}`;
};

export const createKitMaterial = (
  textures: CharacterTextures,
  decals: Texture | null,
  belt: number,
): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    normalMap: textures.kitNormal,
    normalScale: new Vector2(1, 1),
    // Sleeves, collars and hats are open, so their insides show.
    side: DoubleSide,
  });
  material.defines = { ...material.defines, LETTERED: "" };
  patch(material, "KIT", {
    kitMask: { value: textures.kitMask },
    clothMap: { value: textures.cloth },
    clothNormal: { value: textures.clothNormal },
    decalMap: { value: decals ?? textures.kitMask },
    lettered: { value: decals ? 1 : 0 },
    beltColor: { value: new Color(belt) },
    decalRects: { value: DECAL_RECTS.map((r) => new Vector4().fromArray(r)) },
  });
  return material;
};

export const createSkinMaterial = (
  textures: CharacterTextures,
  face: Pick<Face, "color" | "normal">,
  { tint, beard, hair }: Pick<Identity, "tint" | "beard" | "hair">,
): MeshStandardMaterial => {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    normalMap: face.normal,
    normalScale: new Vector2(0.9, 0.9),
  });
  patch(material, "SKIN", {
    faceMap: { value: face.color },
    armMap: { value: textures.arm },
    armNormal: { value: textures.armNormal },
    beardMap: { value: textures.beards },
    beard: { value: new Vector3(...beard) },
    beardColor: { value: new Color(hair) },
    tint: { value: tint },
  });
  return material;
};
