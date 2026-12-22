import type { ArmGoal } from "../arms";
import type { ArmKey } from "../clip";
import {
  gloveArm,
  mixArm,
  mixMoment,
  type Moment,
  type PlayedKeys,
  playTake,
  recordedEvents,
  recordedMoment,
  rise,
  throwingWrist,
  tipped,
} from "../recorded/fielding";
import type { Keys } from "../tracks";
import { lerp, scale } from "../vec";
import type { AuthoredClip } from "./shared";
import {
  at,
  GATHER,
  gatherL,
  gatherR,
  READY,
  readyArmL,
  readyArmR,
  STAND,
  standArmL,
  standArmR,
} from "./shared";

/**
 * Overhand throw shared by infielders, outfielders, the catcher and the pivot: the recorded
 * pitcher's stride, turn and arm without the leg kick. Fielders and pitchers throw with the same
 * mechanics; fielders stride a little shorter. Starts gathered with both hands at the chest at
 * `t0`; the ball leaves at `r`; ends standing over the front foot at `end`.
 */
const TAKE = "pitchB";
/** The back foot's place, and how much of the pitcher's stride a fielder takes. */
const PUSH = [-0.18, 0.12] as const;
const STRIDE = 0.86;
/** The front foot skims the ground instead of being kicked up. */
const STEP_HEIGHT = 0.26;

const START_L = [0.2, 0, 0.34, -50, 0];
const START_R = [-0.36, 0, 0.06, -62, 16];

const placed = (row: readonly number[], height = 1): number[] => [
  row[0] * STRIDE + PUSH[0],
  row[1] * height,
  row[2] * STRIDE + PUSH[1],
  ...row.slice(3),
];

/** The recorded man leans toward his arm as he lets go; good throwers lean to the glove side. */
const OVER = 34;
/** Degrees the hips and the chest go on down after the ball is gone. */
const FOLLOW = [8, 14] as const;

const armsFolded = (moment: Moment): Moment => ({ ...moment, armL: readyArmL, armR: readyArmR });

const events = recordedEvents(TAKE);
const exitOf = () => {
  const front = placed(recordedMoment(TAKE, events.land).footL);
  return { x: front[0] - STAND.footL[0], z: front[2] - STAND.footL[2], yaw: 0 };
};

/** A glove arm that goes quite straight snaps at the elbow, so it stays a little bent. */
const SOFT = 0.44;
const EASE = 0.05;
const bentArm = (arm: ArmGoal): ArmGoal => {
  const reach = Math.hypot(...arm.at);
  if (reach <= SOFT) return arm;
  const eased = SOFT + EASE * (1 - Math.exp((SOFT - reach) / EASE));
  return { ...arm, at: scale(arm.at, eased / reach) };
};

let latest: { key: string; keys: PlayedKeys } | null = null;
/** The body and the arms of a throw are asked for one after the other. */
const played = (t0: number, r: number, end: number): PlayedKeys => {
  const key = `${t0}|${r}|${end}`;
  if (latest?.key !== key) latest = { key, keys: playThrow(t0, r, end) };
  return latest.keys;
};

const playThrow = (t0: number, r: number, end: number): PlayedKeys => {
  const s = (r - t0) / 0.55;
  const before = (seconds: number): number => r - seconds * s;
  const plant = before(0.13);
  const land = r + Math.min(0.45, (end - r) * 0.62);
  const exit = exitOf();
  const finish: Moment = {
    pelvis: at(0, STAND.pelvis, exit.x, exit.z).slice(1),
    hips: STAND.hips,
    chest: STAND.chest,
    armL: standArmL,
    armR: standArmR,
    footL: at(0, STAND.footL, exit.x, exit.z).slice(1),
    footR: at(0, STAND.footR, exit.x, exit.z).slice(1),
  };
  const gathered: Moment = {
    ...GATHER,
    armL: gatherL,
    armR: gatherR,
    footL: START_L,
    footR: START_R,
  };
  const pace: Keys = [
    [t0, events.top + 0.08],
    [plant, events.plant],
    [r, events.release],
    [r + 0.1, events.release + 0.12],
    [land, events.land - 0.12],
    [end, events.land + 0.15],
  ];
  const shape = (recorded: Moment, t: number): Moment => {
    const lifted = rise(t, before(0.42), before(0.32));
    const over = rise(t, plant - 0.06 * s, r - 0.01) * (1 - rise(t, r + 0.08, r + 0.4));
    const moment: Moment = {
      ...recorded,
      ...tipped(recorded, OVER * over),
      pelvis: placed(recorded.pelvis),
      footL: placed(recorded.footL, lerp(1, STEP_HEIGHT, 1 - rise(t, plant, r)) * lifted),
      footR: placed(recorded.footR),
      armL: bentArm(gloveArm(recorded.armL, t, { opens: before(0.35), plant, release: r })),
      armR: throwingWrist(recorded.armR, t - r),
    };
    const joined = 1 - rise(t, t0, before(0.2));
    const [x, , z, yaw, lift] = mixMoment(moment, gathered, {
      footL: 1 - rise(t, before(0.4), before(0.17)),
    }).footL;
    const stepped = { ...moment, footL: [x, moment.footL[1], z, yaw, lift] };
    const joinedUp = mixMoment(stepped, gathered, { body: joined, footL: 0, footR: 0 });
    // The arms fold in front of the belt first. Straight down from the follow-through they swing wide.
    const folding = rise(t, r + 0.14, r + 0.42);
    const folded = mixMoment(joinedUp, armsFolded(joinedUp), { armL: folding, armR: folding });
    const lowered = rise(t, r + 0.4, end - 0.05);
    const { footL, ...rest } = mixMoment(folded, finish, {
      armL: lowered,
      armR: lowered,
      body: rise(t, r + 0.16, end - 0.05),
      footL: rise(t, land - 0.05, end - 0.02),
      footR: rise(t, r + 0.12, land - 0.04),
    });
    // Squaring up, the front foot turns on its ball.
    const heel = 18 * rise(t, land - 0.08, land) * (1 - rise(t, end - 0.09, end - 0.01));
    const follow = rise(t, r - 0.02, r + 0.22) * (1 - rise(t, r + 0.3, end - 0.02));
    const bent = (angles: readonly number[], by: number): number[] => [
      angles[0],
      angles[1] + by * follow,
      angles[2],
    ];
    return {
      ...rest,
      hips: bent(rest.hips, FOLLOW[0]),
      chest: bent(rest.chest, FOLLOW[1]),
      footL: [...footL.slice(0, 4), Math.max(footL[4], heel)],
    };
  };
  // The keys before the first of these belong to whatever comes before the throw.
  return playTake({ take: TAKE, pace, from: t0 + 1 / 60, to: end, shape });
};

export const throwBody = (t0: number, r: number, end: number): AuthoredClip => {
  const s = (r - t0) / 0.55;
  const before = (seconds: number): number => r - seconds * s;
  const { pelvis, hips, chest, footL, footR } = played(t0, r, end);
  const [x, z] = PUSH;
  return {
    duration: end,
    loop: false,
    markers: { plant: before(0.13), release: r },
    exit: exitOf(),
    pelvis,
    hips,
    chest,
    look: [
      [0, 0, 1.2, 18],
      [end, 0, 1.4, 18],
    ],
    armL: [],
    armR: [],
    footL: [[t0, ...START_L], ...footL],
    // A quick step up to the front foot, sideways to the target, then it pushes off.
    footR: [
      [t0, ...START_R],
      [before(0.42), -0.28, 0.04, 0.08, -76, 12],
      [before(0.32), x, 0, z, -88, 0],
      ...footR.filter(([t]) => t > before(0.3)),
    ],
    gripR: [
      [0, 0.45],
      [r - 0.01, 0.45],
      [r + 0.03, 0.2],
      [end, 0.35],
    ],
  };
};

export const throwArms = (
  t0: number,
  r: number,
  end: number,
  fromL: ArmGoal,
  fromR: ArmGoal,
): { armL: ArmKey[]; armR: ArmKey[] } => {
  const { armL, armR } = played(t0, r, end);
  const s = (r - t0) / 0.55;
  const leaving = (from: ArmGoal, keys: readonly ArmKey[]): ArmKey[] => [
    [t0, from],
    ...keys.map(
      ([t, goal]): ArmKey => [t, mixArm(goal as ArmGoal, from, 1 - rise(t, t0, r - 0.3 * s))],
    ),
  ];
  return { armL: leaving(fromL, armL), armR: leaving(fromR, armR) };
};

export const throwStart = READY;
