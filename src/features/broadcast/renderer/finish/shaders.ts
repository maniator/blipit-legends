/** Full-screen programs that turn the rendered field into a broadcast picture. */

export const COVER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

const VIEW = /* glsl */ `
uniform highp sampler2D depth;
uniform vec4 lens; // near, far, tangent of half the field of view: x, y
float viewZ(vec2 uv) {
  float d = texture2D(depth, uv).x;
  return lens.x * lens.y / (lens.y - d * (lens.y - lens.x));
}`;

/** Corners, feet and folds are darker because less of the sky reaches them. */
export const OCCLUSION = /* glsl */ `
#define TURNS 5.0
varying vec2 vUv;
uniform vec2 texel;
${VIEW}
const float REACH = 0.42; // metres
vec3 place(vec2 uv) {
  float z = viewZ(uv);
  return vec3((uv * 2.0 - 1.0) * lens.zw * z, z);
}
void main() {
  vec3 p = place(vUv);
  if (p.z > 260.0) { gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0); return; }
  // The nearer neighbour on each side belongs to the same surface.
  vec3 r = place(vUv + vec2(texel.x, 0.0)) - p, l = p - place(vUv - vec2(texel.x, 0.0));
  vec3 t = place(vUv + vec2(0.0, texel.y)) - p, b = p - place(vUv - vec2(0.0, texel.y));
  vec3 n = normalize(cross(abs(t.z) < abs(b.z) ? t : b, abs(r.z) < abs(l.z) ? r : l));
  vec2 radius = REACH / (lens.zw * 2.0 * p.z);
  // Too small to see: spare the work on far seats.
  float pixels = radius.y / texel.y;
  if (pixels < 2.0) { gl_FragColor = vec4(1.0); return; }
  radius *= min(1.0, 90.0 / pixels);
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float shade = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float k = (float(i) + 0.5) / float(SAMPLES);
    float a = k * TURNS * 6.2832 + spin;
    vec3 v = place(vUv + vec2(cos(a), sin(a)) * radius * k) - p;
    float d2 = dot(v, v);
    float near = max(0.0, 1.0 - d2 / (REACH * REACH));
    shade += near * near * max(0.0, dot(v, n) - 0.012 - p.z * 0.00012) / (sqrt(d2) + 0.01);
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - shade * 2.6 / float(SAMPLES), 0.0, 1.0)), 1.0);
}`;

/** Smooths the sampling pattern away without smearing shade across an outline. */
export const SOFTEN = /* glsl */ `
varying vec2 vUv;
uniform vec2 texel;
uniform sampler2D source;
${VIEW}
void main() {
  float z = viewZ(vUv), sum = 0.0, weight = 0.0;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    vec2 uv = vUv + (vec2(x, y) - 0.5) * texel;
    float w = max(0.02, 1.0 - abs(viewZ(uv) - z) * 3.0);
    sum += texture2D(source, uv).r * w;
    weight += w;
  }
  gl_FragColor = vec4(vec3(sum / weight), 1.0);
}`;

/** How far out of focus something is, 0 to 1; only what lies beyond the subject goes soft. */
const FOCUS = /* glsl */ `
uniform vec2 focus; // metres to the subject, blur of something infinitely far as a share of the picture's height
float softness(float z) {
  // Distance decides it, as in a real lens: twice as far as the subject is half of the way there.
  return max(0.0, 1.0 - focus.x * 1.04 / z);
}`;

/** How far the park slid across the picture while the shutter was open. */
const SLIDE = /* glsl */ `
uniform float swing;
uniform mat4 before; // from this picture's view space to the previous picture's screen
vec2 slideAt(vec2 uv, float z) {
  if (swing <= 0.0) return vec2(0.0);
  vec4 was = before * vec4((uv * 2.0 - 1.0) * lens.zw * z, -z, 1.0);
  vec2 slide = (uv - (was.xy / was.w * 0.5 + 0.5)) * swing;
  return slide * min(1.0, 0.07 / max(length(slide), 1e-5));
}`;

/** What may be smeared, so a sharp player never bleeds into the stands. */
export const BACKDROP = /* glsl */ `
varying vec2 vUv;
uniform vec2 texel;
uniform sampler2D source;
uniform float swing;
${VIEW}
${FOCUS}
void main() {
  // A smoothed outline is part player, part stands: count it as player or it leaves a halo.
  float z = viewZ(vUv);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    z = min(z, viewZ(vUv + vec2(x, y) * texel));
  }
  vec4 c = texture2D(source, vUv);
  // Alpha is one for the park and zero for whoever moves in it.
  float w = max(softness(z) * step(0.0005, focus.y), swing * step(0.99, c.a)) + 0.0005;
  gl_FragColor = vec4(min(c.rgb, vec3(12.0)) * w, w);
}`;

/**
 * Spreads the soft part of the picture over the shape of the lens and along the camera's swing.
 * Done at half size: what comes out is a blur, and it takes a quarter of the work.
 */
export const SMEAR = /* glsl */ `
varying vec2 vUv;
uniform vec2 texel;
uniform sampler2D source;
${VIEW}
${FOCUS}
${SLIDE}
void main() {
  float z = viewZ(vUv);
  vec2 slide = slideAt(vUv, z);
  // Radius as a share of the picture, so it looks the same at every resolution.
  vec2 radius = vec2(texel.x / texel.y, 1.0) * softness(z) * focus.y;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec4 sum = vec4(0.0);
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) + 0.5) / float(TAPS);
    float a = float(i) * 2.39996 + turn * 6.2832;
    float along = fract(k * 7.0 + turn + k / 7.0) - 0.5;
    sum += texture2D(source, vUv + vec2(cos(a), sin(a)) * radius * sqrt(k) + slide * along);
  }
  gl_FragColor = sum / float(TAPS);
}`;

/** Light that spills in the lens: lamps, helmets, white cloth in full sun. */
export const GLOW = /* glsl */ `
varying vec2 vUv;
uniform vec2 texel;
uniform sampler2D source;
void main() {
  vec3 sum = vec3(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec3 c = min(texture2D(source, vUv + (vec2(x, y) * 2.0 - 1.0) * texel).rgb, vec3(8.0));
    float peak = max(c.r, max(c.g, c.b));
    sum += c * smoothstep(0.9, 2.2, peak);
  }
  gl_FragColor = vec4(sum * 0.25, 1.0);
}`;

export const SPREAD = /* glsl */ `
varying vec2 vUv;
uniform vec2 along;
uniform sampler2D source;
void main() {
  vec3 c = texture2D(source, vUv).rgb * 0.227;
  c += (texture2D(source, vUv + along * 1.385).rgb + texture2D(source, vUv - along * 1.385).rgb) * 0.316;
  c += (texture2D(source, vUv + along * 3.231).rgb + texture2D(source, vUv - along * 3.231).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;

export const PICTURE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D source;
uniform sampler2D shade;
uniform sampler2D smeared;
uniform sampler2D glow;
uniform vec2 texel;
uniform float seed;
${VIEW}
${FOCUS}
${SLIDE}
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
vec3 at(vec2 uv) { return min(texture2D(source, uv).rgb, vec3(12.0)); }
void main() {
  vec4 plain = texture2D(source, vUv);
  vec3 color = plain.rgb;
  float z = viewZ(vUv);
  float soft = softness(z) * focus.y;

  vec2 slide = plain.a > 0.99 ? slideAt(vUv, z) : vec2(0.0);
  float streak = length(slide / vec2(texel.x / texel.y, 1.0));
  // Slightly soft people stay as they are: smearing would dissolve them into a streaking park.
  float least = mix(0.0022, 0.0006, plain.a);
  float smear = max(smoothstep(least, least + 0.001, soft), smoothstep(0.0012, 0.0030, streak));
  if (smear > 0.0) {
    // Four looks between the pixels of the half-size blur leave no trace of its pattern.
    vec4 sum = vec4(0.0);
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      sum += texture2D(smeared, vUv + (vec2(x, y) * 2.0 - 1.0) * texel);
    }
    color = mix(color, sum.rgb / max(sum.a, 1e-4), smear);
  }
  // Shade belongs to skylight; surfaces in full sun lose much less of theirs.
  float lit = smoothstep(0.25, 1.4, dot(color, LUMA));
  color *= mix(texture2D(shade, vUv).r, 1.0, lit * 0.45);
  color += texture2D(glow, vUv).rgb * 0.10;
  // Television cameras crisp up edges, more so than any lens; blurred parts have none to crisp.
  vec2 step_ = max(texel, vec2(texel.x / texel.y, 1.0) / 1080.0) * 0.9;
  vec3 around = 0.25 * (at(vUv + vec2(step_.x, 0.0)) + at(vUv - vec2(step_.x, 0.0)) + at(vUv + vec2(0.0, step_.y)) + at(vUv - vec2(0.0, step_.y)));
  float here = dot(plain.rgb, LUMA), near = dot(around, LUMA);
  float crisp = clamp((here - near) / (0.5 * (here + near) + 0.04), -0.35, 0.35);
  color *= 1.0 + crisp * CRISP * (1.0 - smear);

  vec2 q = vUv - 0.5;
  color *= 1.0 - dot(q, q) * 0.2;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  // A broadcast grade: a little less color than the eye sees, cool shadows.
  vec3 c = gl_FragColor.rgb;
  float y = dot(c, LUMA);
  c = mix(vec3(y), c, 0.95);
  c *= mix(vec3(0.98, 0.997, 1.025), vec3(1.0), smoothstep(0.02, 0.35, y));
  gl_FragColor.rgb = clamp(c, 0.0, 1.0);
  #include <colorspace_fragment>
  float noise = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor.rgb += (noise - 0.5) * 0.014;
}`;
