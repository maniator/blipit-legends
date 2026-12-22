import { Color, DoubleSide, MeshStandardMaterial, type Texture, Vector2, Vector4 } from "three";

import { DECAL_RECTS } from "./assemble";
import type { CharacterTextures } from "./assets";
import { applySurface } from "./characterMaterial";

const KIT_HEAD = /* glsl */ `
uniform sampler2D kitMask;
uniform sampler2D clothMap;
uniform sampler2D clothNormal;
uniform sampler2D decalMap;
uniform float lettered;
uniform vec3 beltColor;
uniform vec4 decalRects[ ${DECAL_RECTS.length} ];
varying vec3 vDecal;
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

/** Every sheet is read, whichever is used, so that neighbouring pixels agree on the mip level. */
const KIT_BUMPS = `vec3 mapN = vSheet > 2.5 ? vec3( 0.0, 0.0, 1.0 ) : mix( texture2D( normalMap, vNormalMapUv ), texture2D( clothNormal, vNormalMapUv ), step( 0.5, vSheet ) ).xyz * 2.0 - 1.0`;

const FACING = "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;";
/**
 * An arm across the chest pushes the cloth of the armpit through itself. Those folds keep the light
 * of the cloth around them; only sleeve ends and the collar show a real inside.
 */
const FOLDED = `float faceDirection = gl_FrontFacing || ( vSheet > 0.5 && vSheet < 2.5 && vRest.w < 0.6 && vRest.y < 1.46 ) ? 1.0 : - 1.0;`;

/**
 * Cloth in a fold faces away from the eye, which lit it like the glowing edge of a ball. Ordinary
 * edges keep that glow.
 */
const TURNED = /* glsl */ `
{
  vec3 toEye = normalize( vViewPosition );
  normal = normalize( normal + toEye * max( 0.0, ( gl_FrontFacing ? 0.15 : 0.3 ) - dot( normal, toEye ) ) * step( 0.5, vSheet ) * step( vSheet, 2.5 ) );
}
#include <clearcoat_normal_fragment_begin>`;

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
  applySurface(material, {
    name: "kit",
    head: KIT_HEAD,
    light: CLOTH_LIGHT,
    color: KIT_COLOR,
    rough: "detail.b",
    metal: "metal",
    bumps: KIT_BUMPS,
    also: [
      [FACING, FOLDED],
      ["#include <clearcoat_normal_fragment_begin>", TURNED],
    ],
    uniforms: {
      kitMask: { value: textures.kitMask },
      clothMap: { value: textures.cloth },
      clothNormal: { value: textures.clothNormal },
      decalMap: { value: decals ?? textures.kitMask },
      lettered: { value: decals ? 1 : 0 },
      beltColor: { value: new Color(belt) },
      decalRects: { value: DECAL_RECTS.map((r) => new Vector4().fromArray(r)) },
    },
  });
  return material;
};
