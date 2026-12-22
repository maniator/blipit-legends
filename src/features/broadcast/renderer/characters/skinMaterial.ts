import { Color, MeshStandardMaterial, Vector2, Vector3 } from "three";

import type { CharacterTextures, Face } from "./assets";
import { applySurface } from "./characterMaterial";
import type { Identity } from "./identity";

const SKIN_HEAD = /* glsl */ `
uniform sampler2D faceMap;
uniform sampler2D armMap;
uniform sampler2D armNormal;
uniform sampler2D beardMap;
uniform vec3 beard;
uniform vec3 beardColor;
uniform float tint;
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
/** The dark of the mouth must not mirror the sky. */
const SKIN_GLOSS = /* glsl */ `
#include <lights_physical_fragment>
material.specularColor *= gloss;
material.specularColorBlended *= gloss;
material.specularF90 *= gloss;
`;

const SKIN_BUMPS = `vec3 mapN = mix( texture2D( normalMap, vNormalMapUv ), texture2D( armNormal, vNormalMapUv ), step( 0.5, vSheet ) ).xyz * 2.0 - 1.0`;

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
  applySurface(material, {
    name: "skin",
    head: SKIN_HEAD,
    light: SKIN_LIGHT,
    color: SKIN_COLOR,
    rough: "rough",
    metal: "0.0",
    bumps: SKIN_BUMPS,
    also: [["#include <lights_physical_fragment>", SKIN_GLOSS]],
    uniforms: {
      faceMap: { value: face.color },
      armMap: { value: textures.arm },
      armNormal: { value: textures.armNormal },
      beardMap: { value: textures.beards },
      beard: { value: new Vector3(...beard) },
      beardColor: { value: new Color(hair) },
      tint: { value: tint },
    },
  });
  return material;
};
