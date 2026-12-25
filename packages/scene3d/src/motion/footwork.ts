import type { Vec3 } from "../field/geometry";
import { ankleOver } from "./frame";
import { solePoint } from "./reach";
import { boneOffset, REST_SKELETON, type Side } from "./skeleton";
import { bendDirection } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  axisAngle,
  clamp,
  DEG,
  fromYawPitchRoll,
  lerp,
  mix,
  normalize,
  rotate,
  smooth,
  sub,
} from "./vec";

/**
 * Standing turns and changes of stance. Nobody can rotate on planted feet, so each foot is lifted,
 * carried round and put down in turn, while the head goes first.
 *
 * The rhythm is measured from people turning on the spot in the CMU motion capture database
 * (69_16 and 69_18). It is anything but even: the first foot opens wide in about 0.45 s and takes
 * three quarters of the hips' turn with it, the second closes in 0.3 s, then comes a breath. Feet
 * skim the ground, 1 to 3 cm up; only longer steps go higher.
 */
export interface Footwork {
  /** Pose at the start, in the actor's frame at the start. */
  before: BodyPose;
  /** Pose at the end, in the actor's frame at the end. */
  after: BodyPose;
  /** Whole turn of the actor's frame, radians; positive to the left. */
  turn: number;
  /** How far the frame has turned by now. */
  turned: number;
  /** Where the frame goes, x and z in the frame at the start; still when left out. */
  travel?: Ground;
  /** How far along that it is by now. */
  travelled?: Ground;
  /** 0…1 through the footwork. */
  progress: number;
  /** The eyes are on something already, so they stay there instead of leading the turn. */
  watching?: boolean;
  /** Someone comes to a stop standing up, so a foot in the air comes down at once. */
  stopping?: boolean;
  /** It leads into a run, so a foot that ends in the air swings on instead of waiting there. */
  running?: boolean;
  /** How long all of it takes; unhurried when left out. */
  seconds?: number;
}

type Ground = readonly [x: number, z: number];
const STILL: Ground = [0, 0];

/** Farthest one foot opens in a single step. */
const STEP_TURN = 95 * DEG;
/** Height of a foot that only turns, and what a metre of step adds to it. */
const LIFT = 0.02;
const LIFT_PER_METRE = 0.055;
/** When, within a pair of steps, the first foot is down and the second one comes up and lands. */
const OPENED = 0.52;
const CLOSING = 0.54;
const CLOSED = 0.93;
/** Share of a pair's turn that the hips make while the first foot opens. */
const HIP_SHARE = 0.76;
/** Longest step that is still a step and not a stride. */
const STEP_LENGTH = 1.1;
/** Soles higher than this are in the air. */
const AIRBORNE = 0.012;
/** Seconds a foot that is in the air as someone comes to a stop takes to its first spot. */
const LANDS_WITHIN = 0.26;
/** Highest such a foot's heel is as the ball of it touches down, and the seconds it then needs. */
const HEEL_AT_TOUCH = 52 * DEG;
const HEEL_SETTLES = 0.24;
/** A foot closer to its new spot than this simply settles there. */
const NEAR = 0.05;
/** Seconds a pair of steps needs for a full shift of weight; quicker ones hardly shift it. */
const UNHURRIED = 0.8;
/** Shortest time, seconds, for a pair: with less, people swing round in one step. */
const QUICKEST = 0.36;
/** How far the hips stay with the feet while the way ahead has already swung round. */
const HIPS_BEHIND = 80 * DEG;
const ALIGNED = 9 * DEG;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const spin = (v: Vec3, yaw: number): Vec3 => rotate(axisAngle([0, 1, 0], yaw), v);

const pairsFor = (turn: number): number => Math.max(1, Math.ceil(Math.abs(turn) / STEP_TURN));

/** Seconds an unhurried turn of this size takes. */
export const turnSeconds = (turn: number): number =>
  Math.abs(turn) < ALIGNED ? 0.25 : 0.16 + pairsFor(turn) * 0.4 + Math.abs(turn) * 0.13;

export interface Placed {
  /** Where the ball of the foot is with the foot turned by `yaw` and `pitch`, however loose it is. */
  ball: Vec3;
  yaw: number;
  pitch: number;
  /** How far the foot hangs from its shin, as in `BodyPose.footLoose`. */
  loose: number;
}
export const placedFoot = (pose: BodyPose, side: Side): Placed => {
  const [yaw, pitch] = side === "l" ? pose.footRotL : pose.footRotR;
  const loose = pose.footLoose?.[side === "l" ? 0 : 1] ?? 0;
  return { ball: solePoint({ ...pose, footLoose: undefined }, side), yaw, pitch, loose };
};

/** Does going from one pose to another need the feet to be lifted? */
export const needsSteps = (
  before: BodyPose,
  after: BodyPose,
  turn = 0,
  travel: Ground = STILL,
): boolean =>
  (["l", "r"] as const).some((side) => {
    const [a, b] = [placedFoot(before, side), placedFoot(after, side)];
    const to = spin(b.ball, turn);
    return (
      Math.max(a.ball[1], b.ball[1]) > AIRBORNE ||
      Math.hypot(to[0] + travel[0] - a.ball[0], to[2] + travel[1] - a.ball[2]) > NEAR ||
      Math.abs(wrap(b.yaw + turn - a.yaw)) > ALIGNED
    );
  });

/** The farther either foot has to come round. Both share it, so they keep taking turns. */
const widestTurn = (before: BodyPose, after: BodyPose, turn: number): number =>
  Math.max(
    Math.abs(turn),
    ...(["l", "r"] as const).map((side) =>
      Math.abs(turn + wrap(placedFoot(after, side).yaw - placedFoot(before, side).yaw)),
    ),
  );

/** Seconds that getting from one pose to the other takes on foot. */
export const footworkSeconds = (before: BodyPose, after: BodyPose, turn = 0): number =>
  needsSteps(before, after, turn)
    ? Math.max(0.44, turnSeconds(widestTurn(before, after, turn)))
    : 0.25;

const stepLength = ({ before, after, turn, travel = STILL }: Footwork, side: Side): number => {
  const [a, b] = [placedFoot(before, side).ball, spin(placedFoot(after, side).ball, turn)];
  return Math.hypot(b[0] + travel[0] - a[0], b[2] + travel[1] - a[2]);
};
const farthestStep = (work: Footwork): number =>
  Math.max(stepLength(work, "l"), stepLength(work, "r"));

/** Left-right pairs of steps, the same for both feet so they keep taking turns. */
const pairsOf = (work: Footwork): number =>
  Math.min(
    Math.max(
      pairsFor(widestTurn(work.before, work.after, work.turn)),
      Math.ceil(farthestStep(work) / STEP_LENGTH),
    ),
    Math.max(1, Math.floor((work.seconds ?? Infinity) / QUICKEST)),
  );

/** A foot already in the air lands first; one that ends in the air leaves last; else the inside. */
const leftGoesFirst = ({ before, after, turn }: Footwork): boolean => {
  const height = (pose: BodyPose) => solePoint(pose, "l")[1] - solePoint(pose, "r")[1];
  const [was, will] = [height(before), height(after)];
  if (Math.abs(was) > AIRBORNE) return was > 0;
  if (Math.abs(will) > AIRBORNE) return will < 0;
  return turn + wrap(after.pelvisRot[0] - before.pelvisRot[0]) >= 0;
};

interface Rhythm {
  opened: number;
  closing: number;
  closed: number;
}
const EVEN: Rhythm = { opened: OPENED, closing: CLOSING, closed: CLOSED };
/** In a hurry the foot that has farther to go gets more of the time, or it would flick across. */
const rhythmOf = (work: Footwork): Rhythm => {
  if ((work.seconds ?? Infinity) >= UNHURRIED) return EVEN;
  const [left, right] = [stepLength(work, "l") + 0.2, stepLength(work, "r") + 0.2];
  const opened = clamp((leftGoesFirst(work) ? left : right) / (left + right), 0.3, 0.66);
  return { opened, closing: opened, closed: 0.97 };
};

/** 0…1 between two moments, both ends soft. */
const during = (t: number, from: number, to: number): number =>
  smooth(clamp((t - from) / (to - from), 0, 1));

/** People do not take equal steps. The same movement always gets the same uneven ones. */
const unevenness = ({ before, turn, travel = STILL }: Footwork): number => {
  const mark = Math.sin(
    turn * 91.7 + travel[0] * 57.3 + travel[1] * 33.1 + before.pelvis[0] * 71.9,
  );
  return mark * 43758.5 - Math.floor(mark * 43758.5) - 0.5;
};
/** How far round, or along, the feet are after a number of pairs. */
const shareAfter = (done: number, pairs: number, uneven: number): number =>
  done <= 0 || done >= pairs ? clamp(done / pairs, 0, 1) : (done + uneven * 0.3) / pairs;

/** How far round the hips have come: with the feet, not with the clock. */
const hipsRound = (work: Footwork): number => {
  const pairs = pairsOf(work);
  const local = clamp(work.progress, 0, 1) * pairs;
  const done = Math.min(pairs - 1, Math.floor(local));
  const uneven = unevenness(work);
  const [from, to] = [shareAfter(done, pairs, uneven), shareAfter(done + 1, pairs, uneven)];
  const beat = local - done;
  const opened = HIP_SHARE * during(beat, 0.04, OPENED + 0.06);
  return lerp(from, to, opened + (1 - HIP_SHARE) * during(beat, CLOSING, 1));
};

/** Where a foot is in the starting frame, stepping from spot to spot. */
const stepping = (side: Side, work: Footwork, first: boolean): Placed => {
  const { before, after, turn, progress, travel = STILL } = work;
  const [a, b] = [placedFoot(before, side), placedFoot(after, side)];
  const bend = wrap(b.yaw - a.yaw);
  const pairs = pairsOf(work);
  const spot = (k: number): Placed => {
    const [x, y, z] = add(spin(mix(a.ball, b.ball, k), turn * k), [
      travel[0] * k,
      0,
      travel[1] * k,
    ]);
    // Between two steps a foot stands on the ground, wherever it came from or is going.
    const stands = k > 0 && k < 1;
    return {
      ball: [x, stands ? Math.min(a.ball[1], b.ball[1]) : y, z],
      yaw: a.yaw + (bend + turn) * k,
      pitch: stands ? Math.min(a.pitch, b.pitch) : lerp(a.pitch, b.pitch, k),
      loose: stands ? 0 : lerp(a.loose, b.loose, k),
    };
  };
  const local = clamp(progress, 0, 1) * pairs;
  const done = Math.min(pairs - 1, Math.floor(local));
  const { opened, closing, closed } = rhythmOf(work);
  const airborne = work.stopping && first && done === 0 && a.ball[1] > AIRBORNE;
  const soon = (LANDS_WITHIN * pairs) / (work.seconds ?? Infinity);
  const lands = airborne && soon > 0 ? Math.min(opened, soon) : opened;
  // In a run a foot in the air is on its way: it moves until the run takes over. Anywhere else one
  // that ends off the ground, like on a bag, has to be there in good time.
  const leaves = work.running && first && done === pairs - 1 && b.ball[1] > AIRBORNE;
  const [up, down] = first ? [0, leaves ? 1 : lands] : [closing, closed];
  const swing = clamp((local - done - up) / (down - up), 0, 1);
  const uneven = unevenness(work);
  const [from, to] = [
    spot(shareAfter(done, pairs, uneven)),
    spot(shareAfter(done + 1, pairs, uneven)),
  ];
  if (swing <= 0) return from;
  // The ball of a foot that lands early is down first; its heel follows with the weight.
  // With no time left for that, both are down together.
  const spare = airborne ? ((opened - down) * (work.seconds ?? Infinity)) / pairs : 0;
  const stays = clamp(spare / HEEL_SETTLES, 0, 1);
  const touch = lerp(to.pitch, Math.min(from.pitch, HEEL_AT_TOUCH), stays);
  const heel = smooth((swing - 0.08) / 0.84);
  if (swing >= 1) {
    const weight = stays > 0 ? smooth((local - down) / (opened - down)) : 1;
    return { ...to, pitch: lerp(touch, to.pitch, weight) };
  }
  // Up before it goes anywhere, and there before it comes down; a foot that swings on into a run moves to the very end.
  const k = smooth((swing - 0.08) / (leaves ? 0.92 : 0.84));
  const far = Math.hypot(...sub(to.ball, from.ball));
  const air = Math.sin(Math.PI * swing);
  const ball = mix(from.ball, to.ball, k);
  // The heel of a foot that comes out of a run is up already.
  const peels = 1 - stays * clamp(from.pitch / HEEL_AT_TOUCH, 0, 1);
  return {
    ball: [ball[0], ball[1] + (LIFT + LIFT_PER_METRE * far) * air ** 0.8, ball[2]],
    yaw: lerp(from.yaw, to.yaw, k),
    // The heel peels off first; how much depends on how far the foot is going.
    pitch:
      lerp(from.pitch, touch, heel) +
      peels * (6 + 26 * Math.min(1, far)) * DEG * Math.sin(Math.PI * Math.min(1, swing * 1.25)),
    loose: lerp(from.loose, to.loose, k),
  };
};

export const kneeOf = (pose: BodyPose, side: Side, foot: Placed): Vec3 => {
  const body = fromYawPitchRoll(pose.pelvisRot);
  const out = side === "l" ? 1 : -1;
  const outward = rotate(body, [out, 0, 0]);
  const hip = add(pose.pelvis, rotate(body, boneOffset(REST_SKELETON, `thigh_${side}`)));
  const aim = add(rotate(body, [out * 0.08, 0, 1]), [Math.sin(foot.yaw), 0, Math.cos(foot.yaw)]);
  return bendDirection(hip, ankleOver(foot), aim, outward);
};

/** `kneeOf`, giving way to where the movement itself has the knee as `own` goes to 1. */
export const kneeTowards = (pose: BodyPose, side: Side, foot: Placed, own: number): Vec3 => {
  const knee = side === "l" ? pose.kneeL : pose.kneeR;
  if (own <= 0) return kneeOf(pose, side, foot);
  return own >= 1
    ? knee
    : normalize(mix(normalize(kneeOf(pose, side, foot)), normalize(knee), own));
};

/** Hips, and the shoulders a little further, turned with arms and bat over the feet. */
export const turnTrunk = (pose: BodyPose, hips: number, shoulders: number): BodyPose => {
  const yaw = hips + shoulders;
  const about = (v: Vec3): Vec3 => add(pose.pelvis, spin(sub(v, pose.pelvis), yaw));
  const aim = (v: Vec3): Vec3 => spin(v, yaw);
  return {
    ...pose,
    pelvisRot: [pose.pelvisRot[0] + hips, pose.pelvisRot[1], pose.pelvisRot[2]],
    chestRot: [pose.chestRot[0] + shoulders, pose.chestRot[1], pose.chestRot[2]],
    handL: about(pose.handL),
    handR: about(pose.handR),
    handDirL: aim(pose.handDirL),
    handDirR: aim(pose.handDirR),
    palmL: aim(pose.palmL),
    palmR: aim(pose.palmR),
    elbowL: aim(pose.elbowL),
    elbowR: aim(pose.elbowR),
    batDir: pose.batDir && aim(pose.batDir),
  };
};

/**
 * Replaces the feet of `pose`, given in the actor's frame as it stands now, with feet that step
 * from where they were to where they are going.
 */
export const applyFootwork = (pose: BodyPose, work: Footwork): BodyPose => {
  const { turn, turned, progress, travelled = STILL, watching } = work;
  if (progress <= 0 && turned === 0) return { ...pose, ...feetOf(work.before) };
  if (progress >= 1) return pose;
  const leftFirst = leftGoesFirst(work);
  const p = clamp(progress, 0, 1);
  // Eyes first, then the hips with the opening foot, the shoulders just behind them.
  const round = hipsRound(work);
  const behind = 0.05 * (1 - smooth((p - 0.8) / 0.2));
  const late = hipsRound({ ...work, progress: Math.max(0, p - behind) });
  const hips = clamp(turn * round - turned, -HIPS_BEHIND, HIPS_BEHIND);
  const shoulders = clamp(turn * (late - round), -12 * DEG, 12 * DEG);
  const leads = clamp(turn * (smooth(p + 0.28) - round), -40 * DEG, 40 * DEG);
  const gaze = watching ? -hips : leads;
  const body = turnTrunk(pose, hips, shoulders);
  const place = (side: Side): Placed => {
    const world = stepping(side, work, (side === "l") === leftFirst);
    const ball = spin(sub(world.ball, [travelled[0], 0, travelled[1]]), -turned);
    return { ...world, ball, yaw: world.yaw - turned };
  };
  const [left, right] = [place("l"), place("r")];
  // Weight has to be over the foot that stays before the other can leave the ground.
  const pairs = pairsOf(work);
  const beat = p * pairs - Math.min(pairs - 1, Math.floor(p * pairs));
  // Eased at both ends, or the hips would set off and stop with a jolt.
  const rise = (k: number): number => Math.sin(Math.PI * clamp(k, 0, 1)) ** 2;
  const { opened } = rhythmOf(work);
  const opening = rise(beat / (opened + 0.04));
  const closing = rise((beat - opened + 0.04) / (1 - opened + 0.04));
  const [stays, moves] = leftFirst ? [right, left] : [left, right];
  const calm = Math.min(1, (work.seconds ?? Infinity) / pairs / UNHURRIED) ** 2;
  // The limit is on how far, not on when: feet far apart would turn a shift of weight into a jerk.
  const lean = (k: 0 | 2) =>
    clamp((stays.ball[k] - moves.ball[k]) * 0.16, -0.07, 0.07) * (opening - 0.8 * closing) * calm;
  const pelvis = add(body.pelvis, [lean(0), -0.014 * Math.sin(Math.PI * p), lean(2)]);
  // The hip over the free leg sinks a little.
  const sink = (leftFirst ? -1 : 1) * 3 * DEG * (opening - closing);
  const [yaw, pitch, roll] = body.pelvisRot;
  const [turnedChest, bend, tilt] = body.chestRot;
  const settled: BodyPose = {
    ...body,
    pelvis,
    pelvisRot: [yaw, pitch, roll + sink],
    chestRot: [turnedChest, bend, tilt - sink],
  };
  const arriving = smooth((p - 0.75) / 0.25);
  return {
    ...settled,
    headRot: [
      clamp(pose.headRot[0] + gaze - shoulders, -75 * DEG, 75 * DEG),
      pose.headRot[1],
      pose.headRot[2],
    ],
    footL: ankleOver(left),
    footR: ankleOver(right),
    footRotL: [left.yaw, left.pitch],
    footRotR: [right.yaw, right.pitch],
    footLoose: [left.loose, right.loose],
    kneeL: kneeTowards(settled, "l", left, arriving),
    kneeR: kneeTowards(settled, "r", right, arriving),
  };
};

const feetOf = ({ footL, footR, footRotL, footRotR, footLoose, kneeL, kneeR }: BodyPose) => ({
  footL,
  footR,
  footRotL,
  footRotR,
  footLoose,
  kneeL,
  kneeR,
});
