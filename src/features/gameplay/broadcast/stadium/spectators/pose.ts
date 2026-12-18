import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";

import type { AudienceBeat } from "../../audio/audience";
import { ankleY, type FanStyle, Joint, kneeY, seatHeight } from "./fan";

export interface FanPoseInput {
  style: FanStyle;
  /** Scale of the shared skeleton in world space. */
  size?: number;
  seed: number;
  /** Broadcast clock in milliseconds. */
  time: number;
  /** Signed home-team outcome envelope, zero before the outcome is visible. */
  reaction: number;
  anticipation: number;
  stretch: number;
  music?: AudienceBeat;
  yaw: number;
  pitch: number;
  walking: boolean;
  companion: -1 | 0 | 1;
  reducedMotion: boolean;
}

const { smoothstep, clamp, lerp } = MathUtils;
const turn = 2 * Math.PI;
const shoulderLength = Math.hypot(0.027, 0.28);
const forearmLength = Math.hypot(0.306, 0.004);
const thighLength = 0.48 - kneeY;
const shinLength = kneeY - ankleY;
const walkCycle = 1.06;
const stride = walkCycle * 0.85;

// Scratch space is shared by the synchronous track writer. No allocations
// per fan or per joint, and no history to reset on a replay seek.
const matrix = new Matrix4();
const angles = new Euler(0, 0, 0, "YXZ");
const rotation = new Quaternion(),
  proximal = new Quaternion(),
  upperBody = new Quaternion(),
  identity = new Quaternion();
const origin = new Vector3(),
  hips = new Vector3(),
  pivot = new Vector3(),
  middle = new Vector3();
const handL = new Vector3(),
  handR = new Vector3(),
  ankle = new Vector3(),
  target = new Vector3();
const axis = new Vector3(),
  bind = new Vector3(),
  pole = new Vector3();
const mouth = new Vector3(),
  objectOffset = new Vector3(),
  objectTurn = new Quaternion();

/** Pack three row vectors for the instancing shader. The mesh is authored
 * in bind coordinates, so translation maps each bind pivot to its joint. */
function write(
  data: Float32Array,
  base: number,
  joint: number,
  world: Vector3,
  q: Quaternion,
  x = 0,
  y = 0,
  z = 0,
) {
  const r = matrix.makeRotationFromQuaternion(q).elements;
  let i = base + joint * 12;
  for (let row = 0; row < 3; row++) {
    data[i++] = r[row];
    data[i++] = r[row + 4];
    data[i++] = r[row + 8];
    data[i++] = world.getComponent(row) - x * r[row] - y * r[row + 4] - z * r[row + 8];
  }
}

function direction(a: Vector3, b: Vector3, x: number, y: number, z: number) {
  return rotation.setFromUnitVectors(
    bind.set(x, y, z).normalize(),
    axis.subVectors(b, a).normalize(),
  );
}

/** Locate the elbow or knee at the intersection of two constant-length
 * links. The bend pole keeps the joint on the anatomical side of the limb. */
function jointBetween(start: Vector3, end: Vector3, a: number, b: number) {
  axis.subVectors(end, start);
  const span = axis.length();
  axis.normalize();
  const length = clamp(span, 0.1, a + b - 0.0001);
  if (length !== span) end.copy(start).addScaledVector(axis, length);
  const along = (a * a - b * b + length * length) / (2 * length);
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-7) pole.set(0, 0, 1).addScaledVector(axis, -axis.z);
  middle
    .copy(start)
    .addScaledVector(axis, along)
    .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, a * a - along * along)));
}

function local(out: Vector3, x: number, y: number, z: number) {
  return out
    .set(x, y - 0.48, z)
    .applyQuaternion(upperBody)
    .add(hips);
}

function varying(seed: number, channel: number) {
  let n = Math.imul(seed + channel * 7919, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Irregularly spaced bouts of conversation, a sip, a glance at a phone,
// or a shift in the seat. Each has a short eased entry and exit.
function bout(t: number, period: number, offset: number, duration: number) {
  const u = (t + period * offset) % period;
  return smoothstep(u, 0, 0.54) * (1 - smoothstep(u, duration - 0.56, duration));
}

const motion = {
  t: 0,
  phase: 0,
  rise: 0,
  stretch: 0,
  focus: 0,
  cheer: 0,
  groan: 0,
  clap: 0,
  onBeat: 0,
  wave: 0,
  talk: 0,
  activity: 0,
  eat: 0,
  step: 0,
  walking: false,
  lean: 0,
  turn: 0,
  roll: 0,
};

function sample(input: FanPoseInput) {
  const { seed, style, reducedMotion } = input;
  const m = motion;
  const phase = (m.phase = varying(seed, 1) * turn);
  const t = (m.t = reducedMotion ? 0 : input.time * 0.001);
  const reaction = reducedMotion
    ? 0
    : input.reaction * (style.team === "home" ? 1 : style.team === "away" ? -1 : 0.28);
  const enthusiasm = 0.78 + 0.38 * varying(seed, 2);
  const participates =
    !reducedMotion && !input.walking && style.team !== "away" && varying(seed, 34) < 0.74;
  const reply = participates ? input.music : undefined;
  const cheer = (m.cheer = clamp(enthusiasm * Math.max(reaction, reply?.cheer ?? 0), 0, 1));
  const groan = (m.groan = clamp(-enthusiasm * reaction, 0, 1));
  const lag = 0.18 * varying(seed, 33);
  const stretch = (m.stretch = reducedMotion ? 0 : smoothstep(input.stretch, lag, 0.82 + lag));
  const focus = (m.focus = reducedMotion ? 0 : input.anticipation);
  const walking = (m.walking = input.walking && !reducedMotion);
  const step = (m.step = walking ? (t / walkCycle + phase / turn) % 1 : 0);
  const severe = style.age === "senior" ? 0.08 : style.age === "child" ? -0.08 : 0;
  const stands = varying(seed, 3) < 0.6 - severe;
  const rise = (m.rise = walking
    ? 1
    : Math.max(stretch, stands ? smoothstep(cheer, 0.39 + severe, 0.87 + severe) : 0));
  const idle =
    walking || reducedMotion
      ? 0
      : 1 - Math.max(stretch, focus, Math.abs(reaction), reply?.ready ?? 0, reply?.cheer ?? 0);
  const activity = (m.activity =
    idle *
    bout(t, 8.3 + varying(seed, 4) * 6.7, varying(seed, 5), style.prop === "phone" ? 4.7 : 2.8));
  const talk = (m.talk =
    input.companion *
    idle *
    (1 - activity) *
    bout(t, 10.4 + varying(seed, 6) * 7.5, varying(seed, 7), 3.8));
  const eat = (m.eat = activity * bout(t, 2.64, varying(seed, 8), 1.47));
  const free = style.prop === "none";
  const applause = free && varying(seed, 9) < 0.46;
  m.onBeat = free && reply ? smoothstep(reply.clap, lag, 0.82 + lag) : 0;
  m.clap = Math.max(free ? (reply?.ready ?? 0) : 0, applause ? smoothstep(cheer, 0.05, 0.59) : 0);
  m.wave = applause ? 0 : Math.max(smoothstep(cheer, 0.11, 0.83), free ? activity * 0.68 : 0);
  const breath = Math.sin(phase + t * (1.33 + 0.61 * varying(seed, 10)));
  const sway = Math.sin(phase + t * (0.49 + 0.21 * varying(seed, 11)));
  const shift = idle * bout(t, 7.12 + varying(seed, 12) * 5, varying(seed, 13), 3.68);
  const load = 4 * rise * (1 - rise);
  const reach = style.prop === "drink" ? activity : style.prop === "popcorn" ? eat : 0;
  const lean = (m.lean = walking
    ? 0.072
    : lerp(-0.124 + 0.27 * varying(seed, 14) + 0.096 * shift, 0.025, rise) +
      0.012 * breath +
      0.14 * focus +
      0.18 * groan +
      0.26 * load -
      0.065 * reach -
      0.057 * stretch);
  const yaw = (m.turn = walking
    ? 0.113 * Math.sin(turn * step)
    : 0.105 * (varying(seed, 15) - 0.5) +
      0.038 * sway +
      0.32 * talk +
      clamp(input.yaw, -0.9, 0.9) * 0.21 * focus);
  const roll = (m.roll = walking
    ? 0.03 * Math.cos(turn * step)
    : (0.084 * (varying(seed, 16) - 0.5) + 0.022 * sway) * (1 - stretch) -
      0.08 * talk +
      0.15 * stretch * Math.sin(t * 1.77 + phase));
  upperBody.setFromEuler(angles.set(lean, yaw, roll));
  if (walking)
    hips.set(0.02 * Math.sin(turn * step), 0.8 + 0.011 * (1 - Math.cos(2 * turn * step)), 0);
  else {
    // Sit on the cushion at every height. Shift weight over the feet before
    // straightening, releasing the chair constraint completely when upright.
    const size = input.size ?? 1;
    const front = 0.055 + 0.16 * Math.max(0, 1 - size);
    hips.set(
      0.018 * (varying(seed, 17) - 0.5),
      lerp(seatHeight / size + 0.085, 0.831, rise),
      lerp(front, 0.237, rise) / size + 0.036 * load,
    );
  }
}

function face(input: FanPoseInput) {
  const { style, seed } = input;
  const { t, phase, focus, talk, walking, activity, groan, stretch } = motion;
  const phone = style.prop === "phone" ? activity : 0;
  const snack = style.prop === "drink" ? activity : 0;
  const nod = 0.083 * Math.abs(talk) * Math.sin(t * 7.3 + phase);
  const shake = groan * 0.18 * Math.sin(phase + t * (6.1 + varying(seed, 18)));
  const attentive =
    1 - Math.max(Math.abs(talk), phone, snack, style.prop === "popcorn" ? motion.eat : 0);
  const watch = input.reducedMotion || walking ? 0 : attentive;
  const yaw =
    clamp(input.yaw, -1.32, 1.32) * watch +
    0.94 * talk +
    0.24 * phone +
    shake +
    0.029 * Math.sin(t * 1.91 + phase) +
    0.09 * (varying(seed, 19) - 0.5);
  const pitch =
    clamp(input.pitch, -0.64, 0.78) * watch -
    0.071 * (1 - focus) -
    0.56 * phone +
    0.19 * snack -
    0.316 * groan +
    0.124 * stretch +
    nod +
    0.035 * Math.sin(phase + t * 2.4);
  return rotation.setFromEuler(angles.set(-pitch, yaw, 0.43 * motion.roll - 0.047 * talk));
}

function leg(data: Float32Array, base: number, s: number, { seed, size = 1 }: FanPoseInput) {
  const { rise, walking, step } = motion;
  const thigh = s > 0 ? Joint.LeftThigh : Joint.RightThigh;
  const foot = s > 0 ? Joint.LeftFoot : Joint.RightFoot;
  const spread = varying(seed, 20 + s);
  const x = 0.11 * s;
  local(pivot, x, 0.48, 0);
  if (walking) {
    // In stance, counter the aisle's forward speed exactly. Swing through
    // with an eased return, maintaining support on the opposite foot.
    const p = (step + (s > 0 ? 0 : 0.5)) % 1;
    const lift = clamp((p - 0.54) / 0.46, 0, 1);
    const z = stride * (0.27 - p + smoothstep(lift, 0, 1));
    ankle.set(s * 0.091, 0.077 + 0.071 * Math.sin(Math.PI * lift) ** 2, z);
  } else {
    ankle.set(
      x + s * (0.012 + 0.039 * spread),
      0.077 + Math.max(0, seatHeight / size - 0.506) * (1 - rise),
      lerp(0.18 + 0.05 * spread, 0.234, rise) / size,
    );
  }
  pole.set(s * (walking ? 0.027 : 0.12 + 0.14 * spread), 0, 1);
  jointBetween(pivot, ankle, thighLength, shinLength);
  write(data, base, thigh, pivot, direction(pivot, middle, 0, -thighLength, 0), x, 0.48, 0);
  write(data, base, thigh + 1, middle, direction(middle, ankle, 0, -shinLength, 0), x, kneeY, 0);
  rotation.setFromEuler(angles.set(0, s * (walking ? 0.061 : 0.055 + 0.18 * spread), 0));
  write(data, base, foot, ankle, rotation, x, 0.085, 0.39);
}

/** Gesture destinations are relative to the chest. The arm solver follows
 * them in world space, so a sip and a two-handed sign survive a body lean. */
function destination(out: Vector3, input: FanPoseInput, s: number) {
  const { seed, style } = input;
  const {
    t,
    phase,
    focus,
    walking,
    step,
    activity,
    talk,
    groan,
    clap,
    wave,
    stretch,
    rise,
    cheer,
  } = motion;
  const prop = style.prop;
  if (walking && prop !== "sign" && (s < 0 || prop === "none")) {
    const swing = s * Math.cos(turn * step);
    return out.set(0.224 * s, 0.427 + 0.042 * swing * swing, 0.058 - 0.219 * swing);
  }
  const rest = varying(seed, 24 + s);
  const drift = Math.sin(phase + 1.79 * t);
  const fidget = Math.sin(phase + 3.91 * t);
  const salute = Math.sin(phase + t * (4.86 + 1.4 * varying(seed, 26)));
  const side = s * (0.089 + 0.086 * rest);
  out.set(side, 0.61 + 0.053 * rest + 0.012 * drift, 0.248 + 0.064 * rest + 0.019 * focus);
  const posture = varying(seed, 31);
  if (prop === "none") {
    // Arms folded, hands clasped on the lap, relaxed on the seat arms,
    // or resting separately on the knees.
    if (posture < 0.22) out.set(-s * 0.113, 0.804 + 0.046 * s + 0.006 * drift, 0.203);
    else if (posture < 0.46) out.set(s * 0.033, 0.639 + 0.012 * drift, 0.271);
    else if (posture < 0.73) out.set(s * 0.192, 0.661 + 0.009 * drift, 0.232);
  }
  out.lerp(target.set(s * 0.223, 0.427, 0.086), rise);
  if (prop === "sign") {
    const lift = Math.max(stretch, smoothstep(cheer, 0.15, 0.76), activity);
    return out.set(s * 0.151, 0.679 + lift * (0.669 + 0.022 * salute), 0.307 - 0.091 * lift);
  }
  if (s > 0 && prop === "drink") {
    return out.set(0.173, 0.757 + 0.013 * drift, 0.262);
  }
  if (prop === "popcorn") {
    if (s > 0) return out.set(0.108, 0.727 + 0.013 * drift, 0.249);
    out.lerp(target.set(0.062, 0.839, 0.248), activity);
    return out;
  }
  if (prop === "phone") {
    if (s > 0)
      return out
        .set(0.115, 0.678, 0.27)
        .lerp(target.set(0.042, 0.885 + 0.016 * drift, 0.313), activity);
    out.lerp(target.set(-0.023 + 0.008 * fidget, 0.885 + 0.022 * fidget, 0.291), activity);
  }
  if (s > 0 && (prop === "glove" || prop === "foam")) {
    const hold = prop === "glove" ? 0.27 * focus : 0.41 * activity;
    const lift = Math.max(hold, 0.94 * wave, stretch);
    return out
      .set(0.159, 0.683, 0.273)
      .lerp(target.set(0.209 + 0.091 * salute, 1.417 + 0.041 * drift, 0.186), lift);
  }
  if (s * talk > 0) {
    out.lerp(
      target.set(side * 1.25, 0.867 + 0.071 * fidget, 0.249 + 0.048 * drift),
      Math.abs(talk),
    );
  }
  if (groan > 0 && s < 0 && varying(seed, 27) < 0.57) {
    out.lerp(target.set(-0.067, 1.163, 0.153), groan);
  }
  if (wave > 0) {
    const both = varying(seed, 28) < 0.64;
    const lift = both || s < 0 ? wave : 0.47 * wave;
    out.lerp(
      target.set(s * (0.208 + 0.091 * salute), 1.414 + s * 0.056 * fidget, 0.141 + 0.06 * drift),
      lift,
    );
  }
  if (clap > 0) {
    const beat = input.music?.ready
      ? 1 - motion.onBeat
      : 0.5 + 0.5 * Math.sin(phase + t * (15.4 + 3.1 * varying(seed, 29)));
    out.lerp(
      target.set(s * (0.031 + 0.123 * beat), 0.955 + 0.022 * drift, 0.295 + 0.029 * beat),
      clap,
    );
  }
  if (stretch > 0) {
    out.lerp(target.set(s * (0.118 + 0.066 * drift), 1.505, 0.078), stretch);
  }
  return out;
}

function arm(data: Float32Array, base: number, input: FanPoseInput, s: number) {
  const upper = s > 0 ? Joint.LeftArm : Joint.RightArm;
  const end = destination(s > 0 ? handL : handR, input, s);
  // Reach forward past face height instead of flaring both elbows into
  // the neighbouring seats on the way up and back down.
  const lifting = smoothstep(end.y, 0.74, 1.16) * (1 - smoothstep(end.y, 1.18, 1.51));
  end.z += Math.max(0, 0.34 - end.z) * lifting * Math.max(motion.stretch, motion.wave);
  local(end, end.x, end.y, end.z);
  if (s > 0 && input.style.prop === "drink") {
    // Aim the tip of the straw, accounting for head turn and cup tilt.
    target.set(0.01, 0.142, 0).applyQuaternion(objectTurn).add(objectOffset);
    end.lerp(target.subVectors(mouth, target), motion.activity);
  }
  if (s < 0 && input.style.prop === "popcorn") {
    end.lerp(
      target.copy(mouth).add(axis.set(-0.011, -0.009, 0.048).applyQuaternion(upperBody)),
      motion.eat,
    );
  }
  local(pivot, s * 0.185, 0.98, 0);
  const high = smoothstep(end.y - pivot.y, -0.06, 0.28);
  // Reaching toward the mouth or opposite knee needs the elbow forward
  // of the ribcage. Measure the crossing in the torso's local frame.
  const inward = target.subVectors(pivot, end).dot(axis.set(s, 0, 0).applyQuaternion(upperBody));
  const reach = -target.dot(axis.set(0, 0, 1).applyQuaternion(upperBody));
  const across =
    smoothstep(inward, 0.039, 0.158) * (1 - high) * (1 - smoothstep(reach, 0.216, 0.309));
  pole
    .set(
      s * (0.38 + 0.23 * high + 0.32 * across) * (1 - 0.6 * lifting),
      -1 + 0.77 * high,
      -0.27 - 0.079 * high + 0.98 * across,
    )
    .applyQuaternion(upperBody);
  jointBetween(pivot, end, shoulderLength, forearmLength);
  write(
    data,
    base,
    upper,
    pivot,
    direction(pivot, middle, 0.027 * s, -0.28, 0),
    0.185 * s,
    0.98,
    0,
  );
  // Inherit the upper arm twist. Solving the two rotations independently
  // can turn a raised forearm a half turn inside its sleeve.
  proximal.copy(rotation);
  bind.set(0, -0.306, 0.004).normalize().applyQuaternion(proximal);
  rotation.setFromUnitVectors(bind, axis.subVectors(end, middle).normalize()).multiply(proximal);
  write(data, base, upper + 1, middle, rotation, 0.212 * s, 0.7, 0);
}

function grip(style: FanStyle) {
  const { prop } = style;
  const { activity, phase, t } = motion;
  if (prop === "none" || prop === "sign") return;
  let x = 0,
    y = 0,
    z = 0.032,
    pitch = 0,
    yaw = 0,
    roll = 0;
  if (prop === "drink") {
    x = -0.031;
    z = lerp(0.041, 0.025, activity);
    pitch = -0.44 * activity;
  } else if (prop === "popcorn") {
    x = -0.043;
    z = 0.018;
  } else if (prop === "phone") {
    x = -0.031;
    y = 0.033;
    z = 0.052;
    pitch = 0.72 - 0.35 * activity;
    yaw = 0.22;
  } else if (prop === "foam") {
    z = 0.027;
    roll = 0.16 * Math.sin(t * 4.83 + phase);
  } else {
    z = 0.024;
    yaw = -0.24;
    pitch = -0.19;
  }
  objectOffset.set(x, y, z).applyQuaternion(upperBody);
  objectTurn.setFromEuler(angles.set(pitch, yaw, roll));
  if (prop === "drink" || prop === "popcorn")
    objectTurn.premultiply(rotation.setFromEuler(angles.set(0, motion.turn, 0)));
  else objectTurn.premultiply(upperBody);
}

function held(data: Float32Array, base: number, style: FanStyle) {
  const { prop } = style;
  if (prop === "sign") {
    target.copy(handL).lerp(handR, 0.5);
    target.add(axis.set(0, 0.087, 0.045).applyQuaternion(upperBody));
    write(data, base, Joint.Sign, target, upperBody);
  } else write(data, base, Joint.Sign, origin, identity);
  if (prop === "none" || prop === "sign") write(data, base, Joint.Prop, origin, identity);
  else write(data, base, Joint.Prop, target.copy(handL).add(objectOffset), objectTurn);
}

/** Sample one shared animation track. Every row including unused props
 * is overwritten so recycling a track never borrows the previous pose. */
export function writeFanPose(data: Float32Array, track: number, input: FanPoseInput): void {
  const base = track * 14 * 12;
  sample(input);
  write(data, base, Joint.Body, hips, upperBody, 0, 0.48);
  local(pivot, 0, 1.055, 0);
  const head = face(input);
  write(data, base, Joint.Head, pivot, head, 0, 1.055);
  mouth.set(0, 0.057, 0.108).applyQuaternion(head).add(pivot);
  grip(input.style);
  leg(data, base, 1, input);
  leg(data, base, -1, input);
  arm(data, base, input, 1);
  arm(data, base, input, -1);
  held(data, base, input.style);
}
