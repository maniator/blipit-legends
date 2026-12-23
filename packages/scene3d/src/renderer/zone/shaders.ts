/**
 * Lines and edges are worked out per pixel, so they stay thin and smooth at any size without
 * help from the picture's own smoothing. Colors come out ready mixed with their opacity.
 */
const LAYERS = /* glsl */ `
precision highp float;
uniform float opacity;
out vec4 color;
vec4 over(vec4 below, vec3 ink, float cover) {
  return vec4(ink * cover, cover) + below * (1.0 - cover);
}
/** How much of a pixel is covered, from pixels inside the edge. */
float cover(float inside) { return clamp(inside + 0.5, 0.0, 1.0); }`;

/** A flat piece of the picture at the front of the plate, just large enough for box and ball. */
export const BOX_VERTEX = /* glsl */ `
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec4 sheet; // left, bottom, right, top in metres
uniform float depth;
in vec3 position;
out vec2 at;
void main() {
  at = mix(sheet.xy, sheet.zw, position.xy);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, depth, 1.0);
}`;

export const BOX_FRAGMENT = /* glsl */ `
${LAYERS}
in vec2 at;
uniform vec4 zone; // left, bottom, right, top in metres
uniform vec3 ball; // where it crossed, and its radius
uniform float metre; // pixels
uniform float line; // pixels
uniform float verdict; // 0 not yet, 1 a strike, 2 a ball
uniform vec3 strike;
uniform vec3 miss;
void main() {
  color = vec4(0.0);
  vec2 middle = (zone.xy + zone.zw) * 0.5, half_ = (zone.zw - zone.xy) * 0.5;
  vec2 p = at - middle;
  vec2 q = abs(p) - half_;
  float outside = (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)) * metre;
  // The line lies inside its edge: a pitch that missed never reaches it.
  float into = min(-outside, outside + line);
  color = over(color, vec3(0.0), 0.34 * smoothstep(-line * 1.3 - 1.0, 0.0, into));
  vec2 third = (abs(abs(p) - half_ / 3.0) * metre - line * 0.32);
  float grid = cover(-min(third.x, third.y)) * step(outside, 0.0);
  color = over(color, vec3(1.0), grid * 0.36);
  color = over(color, vec3(1.0), cover(into) * 0.96);

  if (verdict > 0.5) {
    float radius = ball.z * metre;
    float inside = radius - length(at - ball.xy) * metre;
    // Its size is the ball's, or a miss would seem to touch the box. So a small one gets a thick rim.
    float rim = max(line * 1.35, radius * 0.3);
    float ring = cover(min(inside, rim - inside));
    color = over(color, vec3(0.0), 0.7 * smoothstep(-line * 1.6 - 1.0, 0.0, inside));
    // Filled for a strike and hollow for a ball, for whoever can't tell the colors apart.
    if (verdict < 1.5) {
      color = over(color, strike, cover(inside));
    } else {
      color = over(color, vec3(0.03, 0.05, 0.08), cover(inside) * 0.8);
      color = over(color, miss, ring);
    }
  }
  color *= opacity;
}`;

/** The way of the pitch, as wide on the screen as told and always facing it. */
export const TRAIL_VERTEX = /* glsl */ `
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec2 screen; // pixels
uniform vec2 width; // pixels to either side, at the hand and at the plate
in vec3 position;
in vec3 onward; // to the next point
in vec2 place; // side, and share of the way
out float share;
out float aside;
flat out float reach;
void main() {
  vec4 here = projectionMatrix * viewMatrix * vec4(position, 1.0);
  vec4 next = projectionMatrix * viewMatrix * vec4(position + onward, 1.0);
  vec2 way = (next.xy / next.w - here.xy / here.w) * screen;
  way = length(way) > 1e-4 ? normalize(way) : vec2(1.0, 0.0);
  share = place.y;
  float side = mix(width.x, width.y, share);
  // Room for the soft edge and the dark one round it.
  aside = place.x * (side + 3.0);
  here.xy += vec2(-way.y, way.x) * aside * 2.0 / screen * here.w;
  gl_Position = here;
}`;

export const TRAIL_FRAGMENT = /* glsl */ `
${LAYERS}
in float share;
in float aside;
uniform vec2 width;
uniform float head; // share of the way
uniform vec3 ball; // middle and radius, pixels
void main() {
  float side = mix(width.x, width.y, share);
  float inside = side - abs(aside);
  float strength = mix(0.25, 0.9, smoothstep(0.0, 0.7, share));
  color = over(vec4(0.0), vec3(0.0), 0.3 * smoothstep(-3.0, 0.0, inside));
  color = over(color, vec3(1.0), cover(inside));
  // It ends behind the ball and never paints it over.
  float clear = cover(length(gl_FragCoord.xy - ball.xy) - ball.z);
  color *= opacity * strength * clear * step(share, head);
}`;
