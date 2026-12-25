import {
  Color,
  DoubleSide,
  type IUniform,
  type Matrix4,
  MeshStandardMaterial,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from "three";

import REST from "../../motion/skeletonRest.json";
import { DECAL_RECTS } from "./assemble";
import type { CharacterTextures } from "./assets";
import { applySurface } from "./characterMaterial";
import { DECAL_TILES } from "./decals";
import { FIRST_OF_TEAM, MARK_FRAMES, PLACEMENTS, TEAM_TILES } from "./leagueMark";
import type { TeamMark } from "./teamMarks";

/** Pinstripes across the cloth texture, which is 2.5 m wide: one every 28 mm. */
const PINSTRIPES = "90.0";
const THREADS = "1000.0";
/** Per radian around the arm; sixteen in all. */
const SLEEVE_STRIPES = "2.5465";
const jointAt = (name: "upperarm_l" | "lowerarm_l") =>
  new Vector3().fromArray(REST.bones[name].position);
const inGlsl = (v: Vector3) => `vec3( ${v.toArray().map((n) => n.toFixed(5))} )`;
const SHOULDER = jointAt("upperarm_l");
const UPPER_ARM = jointAt("lowerarm_l").sub(SHOULDER).normalize();

const vec2 = (...numbers: readonly number[]) =>
  `vec2( ${numbers.map((n) => n.toFixed(5)).join(", ")} )`;
const [CHEST_X, CHEST_Y, ...CHEST_SIZE] = DECAL_TILES.chest.covers;
/** The number of the chest's lettering tile; see decalAt. */
const CHEST = Object.keys(DECAL_TILES).indexOf("chest").toFixed(1);
const [LOGO_X, LOGO_Y, ...LOGO_SIZE] = TEAM_TILES.chest;

const KIT_HEAD = /* glsl */ `
uniform sampler2D kitMask;
uniform sampler2D clothMap;
uniform sampler2D clothNormal;
uniform sampler2D decalMap;
uniform float lettered;
/** Strength of the piping, the cuff stripes and the pinstripes. */
uniform vec3 trimming;
/** Wear, and clay from falls on the hip and the chest. */
uniform vec3 dirt;
uniform vec3 dirtSeed;
uniform vec4 decalRects[ ${DECAL_RECTS.length} ];
uniform vec3 decalInks[ 4 ];
varying vec3 vDecal;
uniform sampler2D leagueMark;
/** The team's mascot, cap letter and chest logo, and for each a 1 once it is drawn. */
uniform sampler2D teamMark;
uniform vec3 teamMarked;
/** Center and size of the chest logo, in metres of the bind pose. */
uniform vec3 chestLogo;
uniform mat4 markFrames[ ${PLACEMENTS.length} ];
uniform vec4 markRects[ ${PLACEMENTS.length} ];
uniform float markDepths[ ${PLACEMENTS.length} ];
varying float vMark;

float hash13( vec3 p ) {
  p = fract( p * 0.1031 );
  p += dot( p, p.zyx + 31.32 );
  return fract( ( p.x + p.y ) * p.z );
}
float cloud( vec3 p ) {
  vec3 i = floor( p );
  vec3 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  vec2 e = vec2( 0.0, 1.0 );
  return mix(
    mix( mix( hash13( i ), hash13( i + e.yxx ), f.x ), mix( hash13( i + e.xyx ), hash13( i + e.yyx ), f.x ), f.y ),
    mix( mix( hash13( i + e.xxy ), hash13( i + e.yxy ), f.x ), mix( hash13( i + e.xyy ), hash13( i + e.yyy ), f.x ), f.y ),
    f.z );
}
/** 1 within \`reach\` of 0, soft by one pixel. */
float band( float d, float reach ) {
  float soft = fwidth( d ) + 1e-5;
  return 1.0 - smoothstep( reach - 0.5 * soft, reach + 0.5 * soft, abs( d ) );
}
/** Satin stitches lie side by side; seen only from close by. */
float stitches( vec2 on, vec2 dx, vec2 dy ) {
  vec2 stitch = vec2( on.x + on.y, on.x - on.y ) * 62.0;
  float silk = sin( stitch.x * 6.2832 ) * ( 0.7 + 0.3 * sin( stitch.y * 1.6 ) );
  return silk * clamp( 1.0 - 1.6 * 62.0 * ( abs( dx.x + dx.y ) + abs( dy.x + dy.y ) ), 0.0, 1.0 );
}
`;

/** Sheets: 0 gear atlas, 1 jersey, 2 pants, 3 untextured. */
const KIT_COLOR = /* glsl */ `
#include <color_fragment>
vec3 detail = texture2D( kitMask, vNormalMapUv ).rgb;
float drape = texture2D( clothMap, vNormalMapUv ).r;
float metal = vTrim.a;
if ( vSheet > 2.5 ) {
  detail = vec3( 1.0, 0.0, vTrim.a );
  metal = 0.0;
  // The six panels of a cap meet at stitched seams, and rows of stitching stiffen its bill.
  float seam = min( abs( vRest.x ), min( abs( vRest.x * 0.5 + ( vRest.z - 0.045 ) * 0.866 ), abs( vRest.x * 0.5 - ( vRest.z - 0.045 ) * 0.866 ) ) );
  float crown = step( 1.765, vRest.y ) * step( vRest.z, 0.15 ) * step( 0.85, vTrim.a );
  detail.r -= 0.35 * crown * ( 1.0 - smoothstep( 0.0004, 0.0014, seam ) );
  float brim = step( 0.152, vRest.z ) * step( 0.85, vTrim.a );
  float row = ( vRest.z + 6.0 * vRest.x * vRest.x ) / 0.0065;
  float wide = fwidth( row );
  detail.r -= 0.22 * brim * smoothstep( 0.34, 0.46, abs( fract( row ) - 0.5 ) ) * clamp( 1.0 - 2.0 * wide, 0.0, 1.0 );
  // Wool shows as a fine unevenness; hard shells are smooth.
  detail.r *= 1.0 + 0.16 * step( 0.85, vTrim.a ) * ( cloud( vRest.xyz * 900.0 ) - 0.5 ) * clamp( 1.0 - 500.0 * fwidth( vRest.y ), 0.0, 1.0 );
} else if ( vSheet > 0.5 ) {
  float trimmed;
  float pin = vNormalMapUv.x * ${PINSTRIPES};
  float thin = fwidth( pin );
  if ( vSheet < 1.5 && abs( vRest.x ) - 0.205 + 0.15 * ( vRest.y - 1.35 ) > 0.0 ) {
    // Sleeves are cut separately, with their stripes running down the arm.
    vec3 off = vec3( abs( vRest.x ), vRest.yz ) - ${inGlsl(SHOULDER)};
    vec3 arm = ${inGlsl(UPPER_ARM)};
    off -= arm * dot( off, arm );
    pin = atan( off.z, dot( off.xy, vec2( - arm.y, arm.x ) ) ) * ${SLEEVE_STRIPES};
  }
  float across = abs( fract( pin ) - 0.5 );
  float stripes = trimming.z * ( 1.0 - smoothstep( 0.035, 0.035 + max( thin, 0.02 ), across ) ) * clamp( 0.25 / max( thin, 0.0001 ), 0.0, 1.0 );
  if ( vSheet < 1.5 ) {
    float front = step( 0.0, vRest.z );
    float cuff = band( vRest.w - 0.735, 0.026 );
    trimmed = max( front * band( abs( vRest.x ) - 0.024, 0.0032 ) * trimming.x, cuff * trimming.y );
  } else {
    float stripe = vRest.z - mix( 0.018, 0.012, vRest.y );
    trimmed = band( stripe, 0.0055 ) * step( 0.12, abs( vRest.x ) ) * step( vRest.y, 1.03 ) * trimming.x;
  }
  // Threads cross every 2.5 mm, seen only from close by.
  vec2 thread = vNormalMapUv * ${THREADS};
  vec2 apart = fwidth( thread );
  float weave = sin( thread.x * 6.2832 ) * sin( thread.y * 6.2832 ) * clamp( 1.0 - 2.0 * max( apart.x, apart.y ), 0.0, 1.0 );
  detail = vec3( drape * ( 1.05 + 0.10 * weave ), max( trimmed, stripes ), 0.92 );
  metal = 0.0;
}
diffuseColor.rgb = mix( diffuseColor.rgb, vTrim.rgb, detail.g );
{
  vec2 inside = step( abs( vDecal.xy ), vec2( 0.5 ) );
  vec4 area = decalRects[ int( vDecal.z + 0.5 ) ];
  vec2 at = area.xy + vec2( vDecal.x + 0.5, 0.5 - vDecal.y ) * area.zw;
  // The tile changes from one vertex to the next, so the detail level follows the cloth instead.
  vec2 dx = dFdx( vDecal.xy ) * abs( area.zw );
  vec2 dy = dFdy( vDecal.xy ) * abs( area.zw );
  vec2 sewnOn = textureGrad( decalMap, vec2( at.x, 1.0 - at.y ), dx, dy ).rg;
  float sewn = sewnOn.g * inside.x * inside.y * lettered;
  // The plain letter on a cap and the abbreviation only stand in for the team's logo.
  float onChest = step( abs( vDecal.z - ${CHEST} ), 0.02 );
  sewn *= 1.0 - teamMarked.y * step( 1.5, vDecal.z ) - teamMarked.z * onChest;
  int ink = vDecal.z > 1.5 ? 2 : 0;
  vec3 twill = mix( decalInks[ ink ], decalInks[ ink + 1 ], clamp( sewnOn.r / max( sewnOn.g, 0.01 ), 0.0, 1.0 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, twill, sewn );
  // The thread along the edge of a letter pulls it down into the cloth.
  detail.r *= 1.0 - 0.8 * sewn * ( 1.0 - sewn );
  detail.b = mix( detail.b, min( detail.b, 0.78 ), sewn );

  vec2 perSize = ${vec2(...CHEST_SIZE)} / max( chestLogo.z, 0.001 );
  vec2 on = vDecal.xy * perSize + ( ${vec2(CHEST_X, CHEST_Y)} - chestLogo.xy ) / max( chestLogo.z, 0.001 );
  dx = dFdx( vDecal.xy ) * perSize;
  dy = dFdy( vDecal.xy ) * perSize;
  vec2 tile = ${vec2(...LOGO_SIZE)};
  vec2 from = ${vec2(LOGO_X, LOGO_Y)} + vec2( on.x + 0.5, 0.5 - on.y ) * tile;
  vec4 logo = textureGrad( teamMark, vec2( from.x, 1.0 - from.y ), dx * tile, dy * tile );
  logo.a *= teamMarked.z * onChest * step( abs( on.x ), 0.5 ) * step( abs( on.y ), 0.5 );
  logo.a *= gl_FrontFacing ? 1.0 : 0.0;
  diffuseColor.rgb = mix( diffuseColor.rgb, logo.rgb, logo.a );
  detail.r *= mix( 1.0, 0.96 + 0.09 * stitches( on, dx, dy ), logo.a );
  detail.r *= 1.0 - 1.4 * logo.a * ( 1.0 - logo.a );
  detail.b = mix( detail.b, 0.76, logo.a );
}
// The league's mark and the team's logo: embroidered on sleeves and caps, a sticker on helmets.
vec3 acrossX = dFdx( vRest.xyz ), acrossY = dFdy( vRest.xyz );
if ( vMark > 0.5 ) {
  int worn = clamp( int( vMark + 0.5 ) - 1, 0, ${PLACEMENTS.length - 1} );
  vec3 on = ( markFrames[ worn ] * vec4( vRest.xyz, 1.0 ) ).xyz;
  vec4 area = markRects[ worn ];
  vec2 at = area.xy + vec2( on.x + 0.5, 0.5 - on.y ) * area.zw;
  // Neighbouring pixels may wear another mark, so the detail level follows the cloth itself.
  vec2 dx = ( markFrames[ worn ] * vec4( acrossX, 0.0 ) ).xy;
  vec2 dy = ( markFrames[ worn ] * vec4( acrossY, 0.0 ) ).xy;
  bool ofTeam = worn >= ${FIRST_OF_TEAM};
  vec4 mark = ofTeam
    ? textureGrad( teamMark, vec2( at.x, 1.0 - at.y ), dx * area.zw, dy * area.zw ) * vec4( 1.0, 1.0, 1.0, worn == ${FIRST_OF_TEAM} ? teamMarked.x : teamMarked.y )
    : textureGrad( leagueMark, vec2( at.x, 1.0 - at.y ), dx * area.zw, dy * area.zw );
  // Triangles that lead from the outside of a hat to its inside show none.
  float shown = step( abs( vMark - float( worn + 1 ) ), 0.02 ) * step( markDepths[ worn ], on.z );
  shown *= step( abs( on.x ), 0.5 ) * step( abs( on.y ), 0.5 );
  mark.a *= gl_FrontFacing ? shown : 0.0;
  float place = ofTeam ? vMark - ${FIRST_OF_TEAM}.0 : vMark;
  float sewn = step( place, 2.5 );
  float silk = sewn * stitches( on.xy, dx, dy );
  float edge = 4.0 * mark.a * ( 1.0 - mark.a );
  diffuseColor.rgb = mix( diffuseColor.rgb, mark.rgb, mark.a );
  detail.r = mix( detail.r, ( place < 1.5 ? mix( detail.r, 1.0, 0.4 ) : 1.0 ) * ( 0.96 + 0.09 * silk ), mark.a );
  detail.r *= 1.0 - 0.35 * edge * sewn;
  detail.b = mix( detail.b, mix( 0.35, 0.76, sewn ), mark.a );
  metal *= 1.0 - mark.a;
}
diffuseColor.rgb *= detail.r;
if ( dirt.x + dirt.y + dirt.z > 0.0 && vRest.y < 1.5 ) {
  // Infield clay: hems, shoes and knees wear through the day; slides mark a hip, dives the chest.
  vec3 spot = vRest.xyz + dirtSeed;
  float grain = 0.65 * cloud( spot * vec3( 21.0, 13.0, 21.0 ) ) + 0.35 * cloud( spot * 74.0 );
  float fell = max( dirt.y, dirt.z );
  float low = 1.0 - smoothstep( 0.02, 0.26, vRest.y );
  float knee = exp( - pow( ( vRest.y - 0.50 ) / 0.075, 2.0 ) ) * smoothstep( 0.0, 0.05, vRest.z );
  float seat = exp( - pow( ( vRest.y - 0.90 ) / 0.10, 2.0 ) ) * smoothstep( 0.02, 0.09, - vRest.z );
  float side = smoothstep( 0.05, 0.15, vRest.x * sign( dirtSeed.x - 3.0 ) ) * ( 1.0 - smoothstep( 1.02, 1.22, vRest.y ) ) * smoothstep( 0.36, 0.58, vRest.y ) * step( abs( vRest.x ), 0.34 );
  float belly = smoothstep( 0.02, 0.09, vRest.z ) * smoothstep( 0.78, 1.0, vRest.y ) * ( 1.0 - smoothstep( 1.24, 1.40, vRest.y ) ) * step( abs( vRest.x ), 0.24 );
  float worn = 0.55 * low * smoothstep( 0.0, 0.35, dirt.x + 0.3 * fell ) + 0.68 * knee * smoothstep( 0.06, 0.42, dirt.x + 0.35 * fell );
  worn += 0.80 * max( side, 0.8 * seat ) * smoothstep( 0.0, 0.75, dirt.y ) + 0.74 * belly * smoothstep( 0.0, 0.75, dirt.z );
  float clay = smoothstep( 0.55, 1.15, worn + 0.62 * grain ) * min( 1.0, worn * 1.5 ) * 0.8;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.300, 0.150, 0.078 ) * ( 0.7 + 0.5 * grain ), clay );
  detail.b = mix( detail.b, 0.96, clay );
  metal *= 1.0 - clay;
}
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
  // Light goes through thin knit and comes out past the edge of a fold, so its shade starts softly.
  float soft = saturate( ( dot( geometryNormal, directLight.direction ) + 0.25 ) / 1.5625 );
  reflectedLight.directDiffuse += woven * max( soft - facing, 0.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Cloth
`;

/** Every sheet is read, whichever is used, so that neighbouring pixels agree on the mip level. */
const KIT_BUMPS = `vec3 mapN = vSheet > 2.5 ? vec3( 0.0, 0.0, 1.0 ) : mix( texture2D( normalMap, vNormalMapUv ), texture2D( clothNormal, vNormalMapUv ), step( 0.5, vSheet ) ).xyz * 2.0 - 1.0;
// Folds of thin pants show in any light.
mapN.xy *= 1.0 + 0.5 * step( 1.5, vSheet ) * step( vSheet, 2.5 )`;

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

/** Light from the grass left a yellow-green glow on white cloth that faces down. A hint of the park's color stays. */
const PALE_BOUNCE = /* glsl */ `
#include <lights_fragment_end>
{
  float gray = dot( reflectedLight.indirectDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) );
  float own = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 neutral = diffuseColor.rgb * gray / max( own, 0.001 );
  reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, neutral, 0.6 * step( 0.5, vSheet ) * step( vSheet, 2.5 ) );
}`;

const BLANK = [0, 1, 2, 3].map(() => new Color());

export const createKitMaterial = (
  textures: CharacterTextures,
  decals: { map: Texture; inks: Color[] } | null,
  trimming: readonly [piping: number, cuffs: number, pinstripes: number],
  dirt: { amount: IUniform<Vector3>; seed: number },
  marks: readonly Matrix4[] = MARK_FRAMES,
  team: TeamMark | null = null,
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
      ["#include <lights_fragment_end>", PALE_BOUNCE],
      [FACING, FOLDED],
      ["#include <clearcoat_normal_fragment_begin>", TURNED],
    ],
    uniforms: {
      kitMask: { value: textures.kitMask },
      clothMap: { value: textures.cloth },
      clothNormal: { value: textures.clothNormal },
      decalMap: { value: decals?.map ?? textures.kitMask },
      decalInks: { value: decals?.inks ?? BLANK },
      leagueMark: { value: textures.leagueMark },
      teamMark: team?.map ?? { value: textures.leagueMark },
      teamMarked: team?.shown ?? { value: new Vector3() },
      chestLogo: team?.chest ?? { value: new Vector3() },
      markFrames: { value: marks },
      markRects: { value: PLACEMENTS.map(({ at }) => new Vector4(...at)) },
      markDepths: { value: PLACEMENTS.map(({ depth }) => depth) },
      lettered: { value: decals ? 1 : 0 },
      trimming: { value: new Vector3(...trimming) },
      dirt: dirt.amount,
      // Everybody gets dirty in places of their own.
      dirtSeed: { value: new Vector3(dirt.seed * 6, dirt.seed * 17, dirt.seed * 29) },
      decalRects: { value: DECAL_RECTS.map((r) => new Vector4().fromArray(r)) },
    },
  });
  return material;
};
