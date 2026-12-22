/** What the finishing programs know about the camera that took the picture. */

/** Blur up to this share of the picture's height cannot be told from sharp. */
export const SHARP = 0.001;

export const VIEW = /* glsl */ `
uniform highp sampler2D depth;
uniform vec4 lens; // near, far, tangent of half the field of view: x, y
float viewZ(vec2 uv) {
  float d = texture2D(depth, uv).x;
  return lens.x * lens.y / (lens.y - d * (lens.y - lens.x));
}`;

/** How far out of focus something is, 0 to 1; only what lies beyond the subject goes soft. */
export const FOCUS = /* glsl */ `
uniform vec2 focus; // metres to the subject, blur of something infinitely far as a share of the picture's height
float softness(float z) {
  // Distance decides it, as in a real lens: twice as far as the subject is half of the way there.
  return max(0.0, 1.0 - focus.x * 1.04 / z);
}
/**
 * How much of a blur replaces the sharp picture. A park is let go soft early. People who are only
 * slightly soft stay as they are: smearing would dissolve them into a streaking park.
 */
float letGo(float soft, float park) {
  float least = mix(0.0014, ${SHARP.toFixed(4)}, park);
  return smoothstep(least, least + 0.001, soft);
}`;

/** How far the park slid across the picture while the shutter was open. */
export const SLIDE = /* glsl */ `
uniform float swing;
uniform mat4 before; // from this picture's view space to the previous picture's screen
vec2 slideAt(vec2 uv, float z) {
  if (swing <= 0.0) return vec2(0.0);
  vec4 was = before * vec4((uv * 2.0 - 1.0) * lens.zw * z, -z, 1.0);
  vec2 slide = (uv - (was.xy / was.w * 0.5 + 0.5)) * swing;
  return slide * min(1.0, 0.07 / max(length(slide), 1e-5));
}
/** Length of a slide as a share of the picture's height. */
float slid(vec2 slide) { return length(slide * vec2(lens.z / lens.w, 1.0)); }
/** The same as letGo for a slide, of which the shortest ones cannot be seen. */
float streaks(float far) { return smoothstep(0.0012, 0.0030, far); }`;
