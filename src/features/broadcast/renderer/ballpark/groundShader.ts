import { BASES, MOUND_HEIGHT, RUBBER_DISTANCE } from "@feat/broadcast/field/geometry";

const FT = 0.3048;
const BASE_PATH = Math.hypot(BASES[0][0], BASES[0][1]);
const f = (n: number): string => n.toFixed(4);

/** The mound's centre is 18 inches in front of the rubber. */
export const MOUND_CENTRE_Z = -(RUBBER_DISTANCE - 1.5 * FT);
export const MOUND_RADIUS = 9 * FT;

/** Height of the playing surface; actors stand on this. */
export const groundHeight = (x: number, z: number): number => {
  const r = Math.hypot(x, z - MOUND_CENTRE_Z);
  // Flat on top around the rubber, then down about an inch per foot to the edge.
  const top = Math.max(0, Math.abs(x) - 0.76, Math.abs(z + RUBBER_DISTANCE) - 0.45);
  const slope = Math.min(1, Math.max(0, (MOUND_RADIUS - r) / 1.95));
  const eased = slope * slope * (3 - 2 * slope);
  return MOUND_HEIGHT * Math.min(1, Math.max(eased, r < MOUND_RADIUS && top === 0 ? 1 : 0));
};

/**
 * The field is painted per pixel from its real dimensions instead of from a picture, so chalk
 * and grass edges stay sharp from a dugout close-up to a blimp shot.
 */
export const GROUND_DECLARATIONS = /* glsl */ `
uniform sampler2D detailMap;
uniform sampler2D wallMap;
uniform vec4 wallMapFrame;
uniform float mowing;
uniform float grassSheen;
varying vec3 vGround;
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
  float dirt = below(dirtD, 0.0, e);

  float wall = texture2D(wallMap, (p - wallMapFrame.xy) * wallMapFrame.zw).r;
  float track = below(wall - 4.6 + ragged * 0.7, 0.0, e + 0.03);

  // Grass, brighter where the mower laid the blades away from the viewer.
  vec2 lay = vec2(0.0, 1.0);
  // A mower wanders a little and leaves a soft edge.
  float soft = px + 0.1;
  float sway = (mid.b - 0.5) * 0.7 + (near.b - 0.5) * 0.14;
  float m = stripe(p.x + sway, 5.6, soft);
  if (mowing > 0.5 && mowing < 1.5) { float n = stripe(p.y + sway, 5.6, soft); m = m * n; lay = vec2(0.7071); }
  if (mowing > 1.5) { m = stripe(a + sway, 5.6, soft) * 0.6 + stripe(b + sway, 5.6, soft) * 0.4; lay = vec2(0.7071, -0.7071); }
  float inner = step(grassIn, 0.0);
  m = mix(m, stripe(a + b + sway * 0.6, 2.4, soft), inner);
  float facing = dot(normalize(toEye.xz + 1e-4), mix(lay, vec2(0.0, 1.0), inner));
  // Two layers of blades, the finer one only where the camera is close enough to see it.
  float closeUp = clamp(1.0 - px * 30.0, 0.0, 1.0);
  float blade = mix(mix(near.r, 0.45, clamp(px * 5.0, 0.0, 1.0)), texture2D(detailMap, p.yx * 1.13 + 0.61).r, 0.45 * closeUp);
  vec3 grass = mix(vec3(0.014, 0.044, 0.008), vec3(0.088, 0.158, 0.032), blade);
  // Tufts and thin patches between half a metre and a few metres across. These are what a long
  // lens still resolves from center field, where single blades have long since blurred away.
  vec4 tuft = texture2D(detailMap, p * 0.19 + 0.53);
  vec4 patch_ = texture2D(detailMap, p * vec2(0.034, 0.041) + 0.71);
  float lush = (tuft.b - 0.5) * 0.75 + (near.g - 0.5) * 0.35 + (patch_.b - 0.5) * 0.85;
  grass *= 0.94 + 0.3 * (wide.b - 0.5) + lush;
  grass = mix(grass, grass * vec3(1.5, 1.14, 0.62), clamp(0.16 - lush * 0.9, 0.0, 0.42));
  grass = mix(grass, grass * vec3(1.35, 1.12, 0.7), smoothstep(0.58, 0.8, mid.b * 0.6 + wide.b * 0.5) * 0.45);
  grass *= vec3(1.0) + m * (0.08 + 0.12 * abs(facing)) * vec3(1.15, 1.0, 0.7);

  // Infield clay: dragged smooth, damp around home, scuffed where feet dig in.
  vec3 clay = mix(vec3(0.165, 0.083, 0.043), vec3(0.330, 0.182, 0.104), near.g);
  vec4 clod = texture2D(detailMap, p * 0.23 + 0.37);
  clay *= 0.8 + 0.3 * mid.b + (clod.b - 0.5) * 0.6 + (clod.g - 0.5) * 0.35;
  // Watered before the game and drying unevenly.
  clay *= mix(vec3(0.70, 0.66, 0.63), vec3(1.0), smoothstep(0.36, 0.58, mid.b * 0.55 + wide.b * 0.45));
  // Fine grooves left by the drag mat, swept around the mound, with grit scattered over them.
  vec2 sweep = p - vec2(0.0, ${f(-RUBBER_DISTANCE)});
  float swept = length(sweep) + (mid.b - 0.5) * 0.5;
  float drag_ = texture2D(detailMap, vec2(swept * 0.9, atan(sweep.x, sweep.y) * 0.8)).g;
  float groove = sin(swept * 62.0 + near.b * 5.0) * clamp(1.0 - px * 14.0, 0.0, 1.0);
  float fine = texture2D(detailMap, p * 1.9 + 0.23).g;
  clay *= 0.82 + 0.36 * drag_ + 0.07 * groove + 0.5 * (fine - 0.45);
  float worn = 1.0 - smoothstep(0.0, 0.9, length((p - vec2(sign(p.x) * 0.95, -0.2)) * vec2(1.4, 0.8)));
  worn = max(worn, 1.0 - smoothstep(0.0, 1.1, length((p - vec2(0.0, ${f(-RUBBER_DISTANCE + 0.5)})) * vec2(1.3, 0.8))));
  worn = max(worn, 0.7 - 0.7 * smoothstep(0.0, 1.0, length(p - vec2(0.0, 1.6))));
  clay *= 1.0 - 0.3 * worn * (0.6 + 0.8 * near.g);
  vec3 cinder = mix(vec3(0.150, 0.076, 0.044), vec3(0.245, 0.132, 0.080), near.g) * (0.86 + 0.28 * mid.b);

  vec3 color = mix(grass, cinder, track);
  color = mix(color, clay, dirt);
  float bare = max(dirt, track);
  // The cut edge of the turf throws a thin shadow on the dirt, and walls darken the ground at their foot.
  color *= 1.0 - 0.32 * dirt * smoothstep(-0.22 - e, 0.0, dirtD);
  color *= 0.55 + 0.45 * smoothstep(0.0, 1.4, wall);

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
  chalk *= 0.72 + 0.4 * near.g - 0.3 * worn;
  color = mix(color, vec3(0.80, 0.79, 0.76), clamp(chalk, 0.0, 0.94));

  gRough = mix(0.93, 0.97, bare);
  gBump = mix(blade * 0.8, near.g * 0.55 - worn * near.b * 0.8, bare) ;
  return color;
}
`;
