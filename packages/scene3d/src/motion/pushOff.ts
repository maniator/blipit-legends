import { kneeOf, kneeTowards, type Placed, placedFoot, turnTrunk } from "./footwork";
import { ankleOver, hipDrop } from "./frame";
import { boneLength, boneOffset, REST_SKELETON, type Side, SIDES } from "./skeleton";
import { solveJoint } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  clamp,
  DEG,
  dot,
  fromYawPitchRoll,
  lerp,
  mix,
  normalize,
  rotate,
  smooth,
  sub,
} from "./vec";

/**
 * The first two steps of a run. Nobody's feet start in the middle of a stride: one foot swings from
 * where it stood to the first landing while the other pushes off, and then that one follows.
 */
export interface PushOff {
  /** The body as it stood and where its feet will land, both in the actor's frame as it is now. */
  stood: BodyPose;
  lands: Record<Side, BodyPose>;
  /** 0 when a foot leaves its place, 1 when it lands; below 0 it is still standing there. */
  swing: Record<Side, number>;
  /** 0…1 as the heel of a foot that is left behind comes up. */
  heel: Record<Side, number>;
}

const THIGH = boneLength(REST_SKELETON, "thigh_l", "calf_l");
const SHIN = boneLength(REST_SKELETON, "calf_l", "foot_l");

const PUSHING = 48 * DEG;
/** How far the hips can have turned from a foot that is flat on the ground. */
const HIPS_AHEAD = 55 * DEG;
/** Metres before a leg is straight at which the hips begin to come down. */
const SOFT_KNEES = 0.07;
/** Brings the highest point of `k * (1 - k) ** 2`, a third of the way, to 1. */
const EARLY = 27 / 4;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const footAt = (side: Side, { stood, lands, swing, heel }: PushOff): Placed => {
  const [from, to] = [placedFoot(stood, side), placedFoot(lands[side], side)];
  const k = swing[side];
  const round = wrap(to.yaw - from.yaw);
  const up = lerp(from.pitch, Math.max(from.pitch, PUSHING), smooth(heel[side]));
  // A foot pivots on its ball once the heel is up.
  const pivot = smooth((heel[side] - 0.4) / 0.6) * 0.35;
  const { loose } = from;
  if (k <= 0) return { ball: from.ball, yaw: from.yaw + round * pivot, pitch: up, loose };
  // The heel comes up first and the foot follows the knee: it is highest early on, behind the body,
  // and comes in low. Carried ahead at that height it would be someone climbing a stair.
  const along = smooth(k ** 1.35);
  const far = Math.hypot(to.ball[0] - from.ball[0], to.ball[2] - from.ball[2]);
  const [x, y, z] = mix(from.ball, to.ball, along);
  const high = 0.03 + 0.09 * Math.min(1, far);
  const trailing = 44 * DEG * Math.min(1, far) * Math.sin(Math.PI * Math.min(1, k * 1.4));
  return {
    ball: [x, y + high * EARLY * k * (1 - k) ** 2, z],
    yaw: from.yaw + round * lerp(pivot, 1, along),
    pitch: lerp(up, to.pitch, along) + trailing,
    loose: lerp(loose, to.loose, along),
  };
};

/** One correction out of several: the farthest to either side, so that none takes over at once. */
const farthest = (turns: readonly number[]): number =>
  Math.max(0, ...turns) + Math.min(0, ...turns);

/** Gives `pose`, the run as it would be, feet that come from where they stood. */
export const applyPushOff = (pose: BodyPose, work: PushOff): BodyPose => {
  const feet = Object.fromEntries(
    SIDES.map((side) => [side, work.swing[side] >= 1 ? null : footAt(side, work)]),
  ) as Record<Side, Placed | null>;
  // The hips cannot be round before the foot that carries them lets them.
  const held = SIDES.map((side) => {
    const foot = feet[side];
    if (!foot) return 0;
    const ahead = wrap(pose.pelvisRot[0] - foot.yaw);
    // Once a foot is in the air it gives the hips their way back, not all at once.
    const holds = 1 - smooth(work.swing[side] * 2);
    return (clamp(ahead, -HIPS_AHEAD, HIPS_AHEAD) - ahead) * holds;
  });
  const body = turnTrunk(pose, farthest(held), 0);
  const drop = Math.max(
    ...SIDES.map((side) => {
      const foot = feet[side];
      if (!foot) return 0;
      // The hips begin to sink before the leg is straight, and rise again once the foot is off.
      const holds = 1 - smooth(work.swing[side] * 1.5);
      return hipDrop(body, foot, { side, early: SOFT_KNEES }) * holds;
    }),
  );
  const low = Math.min(0.16, drop);
  const [x, y, z] = body.pelvis;
  const sunk: BodyPose = {
    ...body,
    pelvis: [x, y - low, z],
    handL: [body.handL[0], body.handL[1] - low, body.handL[2]],
    handR: [body.handR[0], body.handR[1] - low, body.handR[2]],
  };
  const { l, r } = feet;
  return {
    ...sunk,
    footLoose: [l ? l.loose : (pose.footLoose?.[0] ?? 0), r ? r.loose : (pose.footLoose?.[1] ?? 0)],
    ...(l && {
      footL: ankleOver(l),
      footRotL: [l.yaw, l.pitch] as const,
      kneeL: kneeTowards(sunk, "l", l, smooth((work.swing.l - 0.6) / 0.4)),
    }),
    ...(r && {
      footR: ankleOver(r),
      footRotR: [r.yaw, r.pitch] as const,
      kneeR: kneeTowards(sunk, "r", r, smooth((work.swing.r - 0.6) / 0.4)),
    }),
  };
};

/** How far a foot can be turned from the hips, and how high a heel is before the foot can pivot. */
const FOOT_FROM_HIPS = 52 * DEG;
const PIVOTS = 13 * DEG;

/** A correction this large also decides where the knee points. */
const CORRECTED = 10 * DEG;

/** As far as an ankle stretches. */
const POINTED = 55 * DEG;
/** Lowers the heel of a foot whose toes would point further down than an ankle can. */
const withinAnkle = (pose: BodyPose, side: Side, foot: Placed): Placed => {
  const body = fromYawPitchRoll(pose.pelvisRot);
  const hip = add(pose.pelvis, rotate(body, boneOffset(REST_SKELETON, `thigh_${side}`)));
  let { pitch } = foot;
  for (let i = 0; i < 4; i += 1) {
    const now = { ...foot, pitch };
    const { joint, end } = solveJoint(hip, ankleOver(now), kneeOf(pose, side, now), THIGH, SHIN);
    const toes = rotate(fromYawPitchRoll([foot.yaw, pitch, 0]), [0, 0, 1]);
    const over = Math.asin(clamp(dot(toes, normalize(sub(end, joint))), -1, 1)) - POINTED;
    if (over <= 0.01) break;
    pitch -= over;
  }
  return pitch === foot.pitch ? foot : { ...foot, pitch };
};

/**
 * After a sharp turn: a free foot comes round with the hips, and a planted one holds them back.
 * `share`, 0 to 1, is how much of that is done, for the moments in which a run ends.
 */
export const easeLegs = (pose: BodyPose, share = 1): BodyPose => {
  const beyond = (side: Side, hips: number): number => {
    const off = wrap(placedFoot(pose, side).yaw - hips);
    return off - clamp(off, -FOOT_FROM_HIPS, FOOT_FROM_HIPS);
  };
  const feet = { l: placedFoot(pose, "l"), r: placedFoot(pose, "r") };
  // From flat on the ground to free, by degrees: hips and foot share the twist in between.
  const free = (side: Side): number =>
    smooth(Math.max((feet[side].ball[1] - 0.004) / 0.03, feet[side].pitch / PIVOTS - 0.5));
  const held = SIDES.map((side) => (1 - free(side)) * beyond(side, pose.pelvisRot[0]));
  const hips = share * farthest(held);
  const body = hips === 0 ? pose : turnTrunk(pose, hips, 0);
  const over = { l: 0, r: 0 };
  for (const side of SIDES)
    over[side] = share * beyond(side, body.pelvisRot[0]) * Math.min(1, 3 * free(side));
  const ease = (side: Side): Placed => {
    const foot = { ...feet[side], yaw: feet[side].yaw - over[side] };
    return {
      ...foot,
      pitch: lerp(
        foot.pitch,
        withinAnkle(body, side, foot).pitch,
        share * free(side) * (1 - foot.loose),
      ),
    };
  };
  const [l, r] = [ease("l"), ease("r")];
  const same = l.pitch === feet.l.pitch && r.pitch === feet.r.pitch;
  if (hips === 0 && over.l === 0 && over.r === 0 && same) return pose;
  // A leg that is hardly corrected keeps its own knee, so nothing jumps as the correction ends.
  const asIs = (side: Side, foot: Placed): number =>
    1 -
    smooth(
      (Math.abs(hips) + Math.abs(over[side]) + Math.abs(foot.pitch - feet[side].pitch)) / CORRECTED,
    );
  return {
    ...body,
    footL: ankleOver(l),
    footR: ankleOver(r),
    footRotL: [l.yaw, l.pitch],
    footRotR: [r.yaw, r.pitch],
    kneeL: kneeTowards(body, "l", l, asIs("l", l)),
    kneeR: kneeTowards(body, "r", r, asIs("r", r)),
  };
};
