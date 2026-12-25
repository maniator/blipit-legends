import { VIEW } from "./optics";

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
