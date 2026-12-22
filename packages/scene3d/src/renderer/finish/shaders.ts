/** Full-screen programs that turn the rendered field into a broadcast picture. */
import { FOCUS, SLIDE, VIEW } from "./optics";

export const COVER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

/** What may be smeared, so a sharp player never bleeds into the stands. */
export const BACKDROP = /* glsl */ `
varying vec2 vUv;
uniform vec2 texel;
uniform sampler2D source;
${VIEW}
${FOCUS}
${SLIDE}
void main() {
  vec4 c = texture2D(source, vUv);
  // A smoothed outline is part player, part stands: count it as player or it leaves a halo.
  // Alpha is one for the park and zero for whoever moves in it; lamps add up to more than one.
  float z = viewZ(vUv), park = min(c.a, 1.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 uv = vUv + vec2(x, y) * texel;
    z = min(z, viewZ(uv));
    park = min(park, texture2D(source, uv).a);
  }
  float soft = softness(z);
  // Whoever is shown sharp must not lend the blur behind any light.
  float w = max(soft * letGo(soft * focus.y, park), streaks(slid(slideAt(vUv, z))) * step(0.99, park));
  gl_FragColor = vec4(min(c.rgb, vec3(12.0)), 1.0) * (w + 0.0005);
}`;

/**
 * Spreads the soft part of the picture over the shape of the lens and along the camera's swing.
 * Done at half size: what comes out is a blur, and it takes a quarter of the work.
 */
export const SMEAR = /* glsl */ `
varying vec2 vUv;
uniform vec2 texel;
uniform sampler2D source;
uniform sampler2D plain;
${VIEW}
${FOCUS}
${SLIDE}
void main() {
  float z = viewZ(vUv);
  // Cameras follow people, so people do not streak with the park.
  vec2 slide = slideAt(vUv, z) * step(0.99, texture2D(plain, vUv).a);
  // Radius as a share of the picture, so it looks the same at every resolution.
  vec2 radius = vec2(texel.x / texel.y, 1.0) * softness(z) * focus.y;
  // Sixteen turns over four by four pixels, which the last pass averages away exactly.
  vec2 tile = floor(mod(gl_FragCoord.xy, 4.0));
  float turn = fract((tile.x * 4.0 + tile.y * 5.0 + 0.5) / 16.0);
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

  float far = plain.a > 0.99 ? slid(slideAt(vUv, z)) : 0.0;
  float smear = max(letGo(soft, min(plain.a, 1.0)), streaks(far));
  if (smear > 0.0) {
    // Four looks between the pixels of the half-size blur cover one tile of its pattern. A slight
    // blur has little pattern, and would grow from looking that far.
    vec2 reach = texel * mix(1.0, 2.0, smoothstep(0.002, 0.005, max(soft, far * 0.4)));
    vec4 sum = vec4(0.0);
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      sum += texture2D(smeared, vUv + (vec2(x, y) * 2.0 - 1.0) * reach);
    }
    color = mix(color, sum.rgb / max(sum.a, 1e-4), smear);
  }
  // Shade belongs to skylight; surfaces in full sun lose much less of theirs.
  float lit = smoothstep(0.25, 1.4, dot(color, LUMA));
  color *= mix(texture2D(shade, vUv).r, 1.0, lit * 0.45);
  color += texture2D(glow, vUv).rgb * 0.10;
  // Television cameras crisp up edges, more so than any lens; blurred parts have none to crisp.
  vec2 step_ = max(texel, vec2(texel.x / texel.y, 1.0) / 1080.0) * 0.9;
  vec2 x_ = vec2(step_.x, 0.0), y_ = vec2(0.0, step_.y);
  float here = dot(plain.rgb, LUMA);
  float across = dot(at(vUv + x_) + at(vUv - x_), LUMA) * 0.5, upright = dot(at(vUv + y_) + at(vUv - y_), LUMA) * 0.5;
  float a = here - across, b = here - upright;
  // An edge stands out one way. What stands out both ways is a speck of a soft shadow's pattern.
  float edge = a * b > 0.0 ? sign(a) * abs(a - b) : a + b;
  float crisp = clamp(0.5 * edge / (0.25 * (2.0 * here + across + upright) + 0.04), -0.35, 0.35);
  color *= 1.0 + crisp * CRISP * (1.0 - smear);

  vec2 q = vUv - 0.5;
  color *= 1.0 - dot(q, q) * 0.2;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  // A broadcast grade: a little less color than the eye sees, cool shadows.
  vec3 c = gl_FragColor.rgb;
  float y = dot(c, LUMA);
  c = mix(vec3(y), c, 0.9);
  c *= mix(vec3(0.98, 0.997, 1.025), vec3(1.0), smoothstep(0.02, 0.35, y));
  gl_FragColor.rgb = clamp(c, 0.0, 1.0);
  #include <colorspace_fragment>
  float noise = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor.rgb += (noise - 0.5) * 0.014;
}`;
