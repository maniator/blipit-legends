import { BASES, RUBBER_DISTANCE } from "../../field/geometry";
import { groundHeight, MOUND_CENTRE_Z, MOUND_RADIUS } from "../../field/ground";
import { FIELD_LOGO } from "../../field/logos";

export { groundHeight, MOUND_CENTRE_Z, MOUND_RADIUS };

const FT = 0.3048;
const BASE_PATH = Math.hypot(BASES[0][0], BASES[0][1]);
const f = (n: number): string => n.toFixed(4);

/**
 * The field is painted per pixel from its real dimensions instead of from a picture, so chalk
 * and grass edges stay sharp from a dugout close-up to a blimp shot.
 */
export const GROUND_DECLARATIONS = /* glsl */ `
uniform sampler2D detailMap;
uniform sampler2D wallMap;
uniform sampler2D grassPhoto;
uniform sampler2D clayPhoto;
uniform vec4 wallMapFrame;
uniform float mowing;
uniform vec3 clayMix;
varying vec3 vGround;
#ifdef BULLPEN
// Metres from the edge of the dirt, which no formula here knows about.
varying float vDirt;
#else
uniform sampler2D logoMap;
#endif
float gRough;
float gBump;

float band(float d, float half_, float w) { return 1.0 - smoothstep(half_ - w, half_ + w, abs(d)); }
float below(float d, float edge, float w) { return 1.0 - smoothstep(edge - w, edge + w, d); }
// How much of a distance one pixel covers. Each edge is softened by its own amount, so lines that
// run away from a low camera stay as crisp as the ones across it.
float pixel(float d) { return clamp(fwidth(d) * 0.6, 0.002, 0.6); }
float boxEdge(vec2 p, vec2 c, vec2 h, float t) {
  vec2 q = abs(p - c) - h, w = vec2(pixel(p.x), pixel(p.y));
  float across = band(q.x + t, t, w.x) * below(q.y, 0.0, w.y);
  float along = band(q.y + t, t, w.y) * below(q.x, 0.0, w.x);
  return max(across, along);
}
float stripe(float x, float width, float w) {
  float s = abs(fract(x / (width * 2.0)) - 0.5) * 2.0 * width - width * 0.5;
  return smoothstep(-w, w, s) * 2.0 - 1.0;
}

#ifndef BULLPEN
// The logo painted at a place, if any, and how ragged its edge is there, in metres. Up the base line
// is to the right on the first-base side and to the left on the other, so that both read from
// behind the plate; see field/logos.ts.
vec4 logoAt(vec2 p, vec2 ragged) {
  float a = (p.x - p.y) * 0.70710678;
  float b = (-p.x - p.y) * 0.70710678;
  float side = p.x < 0.0 ? -1.0 : 1.0;
  vec2 at = vec2(side * (max(a, b) - ${f(FIELD_LOGO.along)}), min(a, b) + ${f(FIELD_LOGO.outside)}) / ${f(FIELD_LOGO.size)};
  // Two logos to a row. The slopes are taken here because the rest is skipped where there is none.
  vec2 tile = vec2(0.5, 1.0), dx = dFdx(at) * tile, dy = dFdy(at) * tile;
  at += ragged / ${f(FIELD_LOGO.size)};
  if (max(abs(at.x), abs(at.y)) > 0.5) return vec4(0.0);
  return textureGrad(logoMap, (at + vec2(1.0 + side * 0.5, 0.5)) * tile, dx, dy);
}
#endif

vec3 groundColor(vec3 world, vec3 toEye) {
  vec2 p = world.xz;
  float px = max(length(fwidth(p)) * 0.7, 0.004);
  vec4 near = texture2D(detailMap, p * 0.42);
  vec4 mid = texture2D(detailMap, p * 0.083 + 0.31);
  vec4 wide = texture2D(detailMap, p * 0.011 + 0.17);
  float ragged = (near.g - 0.5) * 0.16 + (mid.b - 0.5) * 0.22;

  // Distances along the first-base line (a) and the third-base line (b).
  float a = (p.x - p.y) * 0.70710678;
  float b = (-p.x - p.y) * 0.70710678;
  float BP = ${f(BASE_PATH)};
  float home = length(p);
  float mound = length(p - vec2(0.0, ${f(MOUND_CENTRE_Z)}));

  // Dirt: everything inside the infield arc that is not the grass square, plus the lanes home.
  // Blades and grains overlap the boundary, so it is never a clean curve.
  float e = 0.03 + min(px, 0.05);
  ragged += (near.r - 0.4) * 0.10;
  float arc = length(p - vec2(0.0, ${f(-RUBBER_DISTANCE)})) - ${f(95 * FT)} + ragged;
  float square_ = max(max(-a, -b), max(a - BP, b - BP)) + ${f(3 * FT)};
  float corners = min(min(length(vec2(a - BP, b)), length(vec2(a, b - BP))), length(vec2(a - BP, b - BP)));
  float grassIn = max(square_ + ragged * 0.6, ${f(13 * FT)} - corners + ragged * 0.6);
  float outer = max(arc, max(-a, -b) - 2.3 + ragged * 0.5);
  float laneA = max(max(abs(b) - ${f(3.2 * FT)}, -a), a - 21.0) + ragged * 0.4;
  float laneB = max(max(abs(a) - ${f(3.2 * FT)}, -b), b - 21.0) + ragged * 0.4;
  float infield = max(outer, -grassIn);
  infield = max(infield, 21.0 - max(a, b));
  float dirtD = min(infield, min(laneA, laneB));
  dirtD = min(dirtD, home - ${f(13 * FT)} + ragged * 0.6);
  dirtD = min(dirtD, mound - ${f(MOUND_RADIUS)} + ragged * 0.4);
  #ifdef BULLPEN
  dirtD = vDirt + ragged * 0.5;
  // Off the field, so there is no warning track here.
  float wall = 9.0;
  #else
  float wall = texture2D(wallMap, (p - wallMapFrame.xy) * wallMapFrame.zw).r;
  #endif
  float dirt = below(dirtD, 0.0, e);

  float track = below(wall - 4.6 + ragged * 0.7, 0.0, e + 0.03);

  // Grass. A mower lays the blades over: those bent away from the camera catch the sky and look
  // pale, those bent toward it look dark. So each pass shows most from the end it runs toward.
  float soft = px + 0.05;
  float sway = (mid.b - 0.5) * 0.14 + (near.b - 0.5) * 0.10;
  float inner = below(grassIn, 0.0, 0.05);
  vec2 view = normalize(toEye.xz + 1e-4);
  float lie;
  // The mower going round the plate in ever wider rings, and out from it and back, like a fan.
  float reach = max(home, 0.5);
  if (mowing > 3.5) lie = stripe(atan(p.x, -p.y) * 34.0 + sway * 0.5, 4.6, soft * 34.0 / reach) * dot(view, p / reach) * 1.15;
  else if (mowing > 2.5) lie = stripe(home + sway, 4.6, soft) * dot(view, vec2(p.y, -p.x) / reach) * 0.7 + stripe(home + sway, 4.6, soft) * 0.4;
  else if (mowing > 1.5) lie = stripe(b + sway, 4.6, soft) * dot(view, vec2(0.7071, -0.7071)) + stripe(a + sway, 4.6, soft) * dot(view, vec2(-0.7071, -0.7071));
  else {
    lie = stripe(p.x + sway, 4.6, soft) * dot(view, vec2(0.0, 1.0));
    if (mowing > 0.5) lie = lie * 0.8 + stripe(p.y + sway, 4.6, soft) * (0.45 + 0.55 * abs(view.x)) * 0.8;
  }
  lie = mix(lie, stripe(p.x + sway * 0.7, 1.9, soft) * dot(view, vec2(0.0, 1.0)), inner);
  // Photographed blades about a metre and a half across, turned so the repeat never lines up
  // with the mowing. The picture is relative to its average, hence the four.
  vec3 blades = texture2D(grassPhoto, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.62).rgb * 4.0;
  float blade = dot(blades, vec3(0.3, 0.6, 0.1)) * 0.4;
  // A second, coarser copy keeps some grain for the long lenses, which blur single blades away.
  vec3 tufts = texture2D(grassPhoto, mat2(0.28, -0.96, 0.96, 0.28) * p * 0.115).rgb * 4.0;
  vec3 grass = vec3(0.040, 0.084, 0.013) * mix(vec3(1.0), blades, 0.85) * mix(vec3(1.0), tufts, 0.4);
  // Turf is tended, so its colour hardly changes over metres: only faint wear and a drier edge.
  float lush = (near.g - 0.5) * 0.20 + (mid.g - 0.5) * 0.16 + (wide.b - 0.5) * 0.16;
  grass *= 1.0 + lush;
  float dry = smoothstep(0.60, 0.82, mid.b * 0.55 + near.b * 0.5) * 0.22;
  // Thin where players stand all summer, and along the edges the rakes and feet cross.
  float posts = min(min(length((p - vec2(0.0, -96.0)) * vec2(0.8, 1.2)), length((vec2(abs(p.x), p.y) - vec2(44.0, -73.0)) * vec2(0.8, 1.2))), 9.0);
  dry += (1.0 - smoothstep(0.4, 3.2, posts + (mid.b - 0.5) * 3.0)) * 0.55;
  dry += (1.0 - smoothstep(0.0, 0.7, dirtD + (near.g - 0.5) * 0.7)) * 0.4;
  grass = mix(grass, grass * vec3(1.75, 1.28, 0.95), clamp(dry, 0.0, 0.75));
  grass *= vec3(1.0) + lie * vec3(0.33, 0.27, 0.36);
  #ifndef BULLPEN
  // Logos are sprayed on the blades: a little ragged at the edge, thinner between the tufts, and
  // with only a hint of the mowing left.
  vec4 logo = logoAt(p, (near.rg - 0.5) * 0.07 + (blades.rg - 1.0) * 0.03);
  float coat = logo.a * clamp(0.34 + 1.05 * blade + (mid.b - 0.5) * 0.7 + (near.b - 0.5) * 0.3, 0.12, 0.92);
  grass = mix(grass, logo.rgb * (0.40 + 0.60 * blade) * (1.0 + 0.22 * lie), coat);
  #endif

  // Infield clay: a sandy mix, dragged smooth before the game and drying from the edges.
  vec3 clay = mix(vec3(0.128, 0.064, 0.034), vec3(0.212, 0.118, 0.067), near.g);
  clay *= 0.93 + 0.14 * mid.g;
  clay *= mix(vec3(0.82, 0.79, 0.77), vec3(1.0), smoothstep(0.30, 0.62, mid.b * 0.35 + wide.b * 0.65));
  // Fine grooves left by the drag mat, swept around the mound, with grit scattered over them.
  vec2 sweep = p - vec2(0.0, ${f(-RUBBER_DISTANCE)});
  float swept = length(sweep) + (mid.b - 0.5) * 0.35;
  float drag_ = texture2D(detailMap, vec2(swept * 0.9, atan(sweep.x, sweep.y) * 0.8)).g;
  float lanes = texture2D(detailMap, vec2(swept * 0.16, atan(sweep.x, sweep.y) * 0.06)).g;
  float groove = sin(swept * 62.0 + near.b * 5.0) * clamp(1.0 - px * 14.0, 0.0, 1.0);
  vec3 grit = texture2D(clayPhoto, mat2(0.6, 0.8, -0.8, 0.6) * p * 0.55).rgb * 4.0;
  clay *= (0.80 + 0.26 * drag_ + 0.14 * lanes + 0.07 * groove) * grit * mix(vec3(1.0), texture2D(clayPhoto, p * 0.09).rgb * 4.0, 0.45);
  // Cleat marks: small dark digs with a pale crumb beside them, thickest where people work.
  vec2 cell = floor(p * 3.4);
  vec4 dice = fract(sin(vec4(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)), dot(cell, vec2(57.3, 97.1)))) * 43758.5453);
  vec2 dig = fract(p * 3.4) - 0.25 - dice.xy * 0.5;
  dig = mat2(cos(dice.z * 6.3), sin(dice.z * 6.3), -sin(dice.z * 6.3), cos(dice.z * 6.3)) * dig;
  float bags = min(length(vec2(a - BP, b)), min(length(vec2(a, b - BP)), length(vec2(a - BP, b - BP))));
  float busy = 0.24 + 0.7 * (1.0 - smoothstep(0.8, 3.4, min(min(home, bags), mound)));
  busy = max(busy, 0.5 * (1.0 - smoothstep(0.2, 1.1, min(abs(b), abs(a)))) );
  float dug = step(dice.w, busy) * (1.0 - smoothstep(0.02, 0.2, px));
  clay *= 1.0 - dug * 0.42 * (1.0 - smoothstep(0.03, 0.13, length(dig * vec2(1.0, 0.42))));
  clay *= 1.0 + dug * 0.3 * (1.0 - smoothstep(0.02, 0.12, length((dig - vec2(0.13, 0.03)) * vec2(1.0, 0.5))));
  float worn = 1.0 - smoothstep(0.0, 0.9, length((p - vec2(sign(p.x) * 0.95, -0.2)) * vec2(1.4, 0.8)));
  worn = max(worn, 1.0 - smoothstep(0.0, 1.1, length((p - vec2(0.0, ${f(-RUBBER_DISTANCE + 0.5)})) * vec2(1.3, 0.8))));
  worn = max(worn, 0.7 - 0.7 * smoothstep(0.0, 1.0, length(p - vec2(0.0, 1.6))));
  clay *= 1.0 - 0.3 * worn * (0.6 + 0.8 * near.g);
  clay *= clayMix;
  vec3 cinder = clayMix * mix(vec3(0.110, 0.049, 0.027), vec3(0.185, 0.086, 0.047), near.g) * (0.86 + 0.28 * mid.b) * grit;

  vec3 color = mix(grass, cinder, track);
  color = mix(color, clay, dirt);
  float bare = max(dirt, track);
  // The cut edge of the turf throws a thin shadow on the dirt, and walls darken the ground at their foot.
  color *= 1.0 - 0.32 * dirt * smoothstep(-0.22 - e, 0.0, dirtD);
  color *= 0.45 + 0.55 * smoothstep(0.0, 1.6, wall);

  // Chalk, slightly broken up by the ground beneath it.
  float wa = pixel(a), wb = pixel(b), wx = pixel(p.x), wy = pixel(p.y);
  float outOfBox = step(1.45, home);
  float lineA = band(b - 0.051, 0.051, wb) * step(0.0, a) * step(0.3, wall);
  float lineB = band(a - 0.051, 0.051, wa) * step(0.0, b) * step(0.3, wall);
  float chalk = max(lineA, lineB) * outOfBox;
  vec2 q = vec2(abs(p.x), p.y + ${f(8.5 * 0.0254)});
  chalk = max(chalk, boxEdge(q, vec2(${f((8.5 + 6 + 24) * 0.0254)}, 0.0), vec2(${f(2 * FT)}, ${f(3 * FT)}), 0.051));
  float catcher = band(abs(p.x) - ${f(21.5 * 0.0254)}, 0.04, wx) * step(0.75, p.y) * step(p.y, 2.5);
  catcher = max(catcher, band(p.y - 2.5, 0.04, wy) * step(abs(p.x), ${f(23 * 0.0254)}));
  chalk = max(chalk, catcher);
  float runLane = band(b + ${f(3 * FT)}, 0.045, wb) * step(BP * 0.5, a) * step(a, BP);
  chalk = max(chalk, runLane);
  vec2 c1 = vec2(a, -b); vec2 c3 = vec2(b, -a);
  vec2 coach = c1.y > c3.y ? c1 : c3;
  float w = max(wa, wb);
  float cb = band(coach.y - 4.6, 0.045, w) * step(18.6, coach.x) * step(coach.x, 24.7);
  cb = max(cb, (band(coach.x - 18.6, 0.045, w) + band(coach.x - 24.7, 0.045, w)) * step(4.6, coach.y) * step(coach.y, 6.4));
  chalk = max(chalk, cb);
  // Laid by hand with a cart: uneven, smudged where people walk, with dust drifted around it.
  float thin = texture2D(detailMap, p * 0.9 + 0.11).g;
  chalk *= clamp(0.55 + 0.75 * near.g + 0.5 * (thin - 0.5) - 0.55 * worn * near.b * 2.0 - 0.25 * dug, 0.0, 1.0);
  // The batters' feet rub out the inside of the boxes and drag the chalk through the dirt.
  vec2 stand_ = abs(vec2(abs(p.x) - 0.85, p.y + 0.1)) - vec2(0.55, 0.85);
  float trodden = 1.0 - smoothstep(-0.35, 0.45, max(stand_.x, stand_.y) + (mid.b - 0.5) * 0.9);
  chalk *= 1.0 - trodden * smoothstep(0.30, 0.62, near.b * 0.55 + thin * 0.45) * 0.95;
  float smear = trodden * smoothstep(0.52, 0.78, texture2D(detailMap, p * vec2(0.31, 0.62) + 0.4).b * 0.6 + near.g * 0.5);
  color = mix(color, vec3(0.50, 0.42, 0.36), smear * 0.42);
  float dust = max(band(b - 0.05, 0.05, 0.16), band(a - 0.05, 0.05, 0.16)) * step(0.3, wall) * step(-0.1, min(a, b)) * outOfBox;
  color = mix(color, vec3(0.62, 0.58, 0.53), dust * 0.28 * thin);
  color = mix(color, vec3(0.80, 0.79, 0.76), clamp(chalk, 0.0, 0.94));

  gRough = mix(0.93, 0.97, bare);
  gBump = mix(min(blade, 0.8) * 0.8, min(grit.g, 1.6) * 0.16 + near.g * 0.3 - worn * near.b * 0.8, bare) ;
  return color;
}
`;
