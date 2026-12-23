import { type ArmGoal, elbowDown } from "../arms";
import type { ArmKey } from "../clip";
import { RUN, runningRows, swingRows } from "../gait";
import type { Keys } from "../tracks";
import { BLEND_SECONDS } from "../types";
import { DEG, lerp, smooth } from "../vec";
import type { AuthoredClip } from "./shared";

/**
 * A standing start that grows into a full sprint. Steps are placed one by one, each foot fixed
 * where it lands while the body accelerates over it, and the last one lands in the pose the
 * running gait begins with.
 */
export interface SprintStart {
  /** Direction of travel in the starting frame, degrees. */
  heading: number;
  from: Record<"pelvis" | "hips" | "chest" | "footL" | "footR", readonly number[]> & {
    armL: ArmGoal;
    armR: ArmGoal;
  };
  /** Reaction before the body starts to move, seconds. */
  delay: number;
  /** Foot that steps first; the plan must end on the left foot. */
  first: "L" | "R";
  plants: readonly number[];
  /** Seconds to reach 63% of top speed; shorter is a harder push. */
  build?: number;
  bat?: { until: number; keys: Keys; hold: Keys };
  /** Lead arm on its way from the first pose into the running rhythm. */
  through?: ArmKey;
}

/** Seconds that a start goes on as a run past its end, and between its poses there. */
const RUNS_ON = BLEND_SECONDS + 0.02;
const RUN_ON_STEP = 0.04;

const TOP_SPEED = 8.2;
const TIME_CONSTANT = 0.8;
/** Degrees that a body leans at the start on top of the lean of a run. It comes up step by step. */
const LEANS = 44;
/** What is left of that as the start turns into a run, which is still speeding up. */
const STILL_LEANS = 6;
const sprintDistance = (t: number, build: number): number =>
  t <= 0 ? 0 : TOP_SPEED * (t - build * (1 - Math.exp(-t / build)));

export const sprintStart = (plan: SprintStart): AuthoredClip => {
  const { heading, from, delay, plants, bat, build = TIME_CONSTANT } = plan;
  const end = plants[plants.length - 1];
  const [dx, dz] = [Math.sin(heading * DEG), Math.cos(heading * DEG)];
  /** Point `d` metres along the run and `side` metres to the runner's left. */
  const spot = (d: number, side: number): [number, number] => [
    from.pelvis[0] + dx * d + dz * side,
    from.pelvis[2] + dz * d - dx * side,
  ];
  const [hipX, , hipZ] = from.pelvis;
  const travel = (t: number): number => sprintDistance(t - delay, build);
  const grow = (t: number): number => Math.min(1, Math.max(0, (t - delay) / (end - delay)));

  const feet: Record<"L" | "R", number[][]> = {
    L: [[0, ...from.footL]],
    R: [[0, ...from.footR]],
  };
  const pelvis: number[][] = [[0, ...from.pelvis]];
  const hips: number[][] = [[0, ...from.hips]];
  const chest: number[][] = [[0, ...from.chest]];
  const armL: ArmKey[] = [[0, from.armL], ...(plan.through ? [plan.through] : [])];
  const armR: ArmKey[] = [[0, from.armR]];
  const other = { L: "R", R: "L" } as const;
  let foot = plan.first;

  const last = travel(end);
  const topSpeed = (travel(end) - travel(end - 0.02)) / 0.02;
  /** The recorded run, as the body has it `share` of a step after a landing. */
  const running = (landed: "L" | "R", share: number) => {
    const { step } = runningRows(topSpeed, 0);
    return runningRows(topSpeed, (share + (landed === "L" ? 0 : 1)) * step, true);
  };
  // From the first landing on, the body is the recorded runner's, bent low at the start.
  const low = (t: number): number => 1 - grow(t);
  for (let t = 0.06; t < plants[0] - 0.02; t += 0.08) {
    const [x, z] = spot(travel(t), 0);
    const settle = Math.min(1, t / 0.3);
    pelvis.push([t, x, lerp(from.pelvis[1], 0.83, settle), z]);
  }
  const bodyAt = (t: number, landed: "L" | "R", share: number): void => {
    const pose = running(landed, share);
    const [x, z] = spot(travel(t) + pose.pelvis[2] * grow(t), pose.pelvis[0] * grow(t));
    const lean = lerp(LEANS, STILL_LEANS, grow(t) ** 1.2);
    pelvis.push([t, x, pose.pelvis[1] - 0.1 * low(t), z]);
    hips.push([t, heading + pose.hips[0], pose.hips[1] + lean * 0.65, pose.hips[2]]);
    chest.push([t, pose.chest[0], pose.chest[1] + lean * 0.35, pose.chest[2]]);
    const held = (arm: ArmGoal): ArmGoal =>
      elbowDown(arm, pose.hips[1] + pose.chest[1] + lean, lean);
    if (t > (plan.through ? plan.through[0] + 0.1 : 0)) armL.push([t, held(pose.armL)]);
    armR.push([t, held(pose.armR)]);
  };
  plants.forEach((t, i) => {
    const g = grow(t);
    const sign = foot === "L" ? 1 : -1;
    const width = lerp(0.1, RUN.width, g) * sign;
    const [x, z] = spot(travel(t) + lerp(0.1, RUN.strike, g), width);
    const previous = i >= 2 ? plants[i - 2] : null;
    // The rear foot leaves the ground just as, or a moment after, the other one lands... then flies.
    const off =
      previous === null ? (i === 0 ? 0.1 : plants[0] + 0.07) : previous + lerp(0.16, 0.11, g);
    const track = feet[foot];
    const from = track[track.length - 1];
    const planted = from.slice(1);
    const air = t - off;
    const toe = i < 1 ? 40 : 62;
    if (off - 0.08 > from[0]) track.push([off - 0.08, ...planted]);
    // The heel peels up over the planted ball of the foot, turning toward the run.
    track.push([off, planted[0], planted[1], planted[2], lerp(planted[3], heading, 0.7), toe]);
    // From there it swings through the way the recorded runner's does, carried along by the hips.
    const [px, pz] = [planted[0] - hipX, planted[2] - hipZ];
    const behind = px * dx + pz * dz - travel(off);
    const aside = px * dz - pz * dx;
    const reach = lerp(0.1, RUN.strike, g);
    const pace = (travel(t) - travel(off)) / air;
    for (const [u, high, along, lift] of swingRows(pace)) {
      const at = off + air * u;
      const [sx, sz] = spot(travel(at) + lerp(behind, reach, along), lerp(aside, width, smooth(u)));
      track.push([at, sx, high, sz, heading, lift]);
    }
    track.push([t, x, 0, z, heading + sign * 4, lerp(16, 6, g)]);
    const until = plants[i + 1];
    if (until === undefined) bodyAt(t, foot, 0);
    else for (const share of [0, 0.25, 0.5, 0.75]) bodyAt(lerp(t, until, share), foot, share);
    foot = other[foot];
  });
  // The foot in the air at the end is where the running gait has it half a cycle on.
  const rear = feet[foot];
  const planted = rear[rear.length - 1].slice(1);
  const off = plants[plants.length - 2] + 0.1;
  rear.push([off - 0.08, ...planted], [off, planted[0], 0, planted[2], heading, 55]);
  const [ex, ez] = spot(last, 0);
  /** A foot of the steady run at a moment past the last landing. */
  const steady = (side: "L" | "R", t: number): number[] => {
    const rows = runningRows(topSpeed, travel(t) - last);
    const [aside, height, ahead, yaw, lift] = side === "L" ? rows.footL : rows.footR;
    const [x, z] = spot(travel(t) + ahead, aside);
    return [t, x, height, z, heading + yaw, lift];
  };
  rear.push(steady("R", end));
  // On at speed for as long as it takes to blend into the run that follows.
  for (let k = 1; k <= Math.round(RUNS_ON / RUN_ON_STEP); k += 1) {
    const t = end + k * RUN_ON_STEP;
    bodyAt(t, "L", (travel(t) - last) / running("L", 0).step);
    feet.L.push(steady("L", t));
    feet.R.push(steady("R", t));
  }
  const reachFar = 40;
  return {
    duration: end,
    runsOn: RUNS_ON,
    loop: false,
    markers: {},
    exit: { x: ex, z: ez, yaw: heading * DEG },
    pelvis,
    hips,
    chest,
    look: [
      [0, dx * reachFar, 1.5, dz * reachFar],
      [end + RUNS_ON, dx * reachFar, 1.5, dz * reachFar],
    ],
    armL,
    armR,
    footL: feet.L,
    footR: feet.R,
    gripL: [
      [0, bat ? 1 : 0.4],
      ...(bat
        ? [
            [bat.until - 0.03, 1],
            [bat.until + 0.05, 0.3],
          ]
        : []),
      [end, 0.45],
    ],
    gripR: [
      [0, bat?.hold[0][2] ? 1 : 0.4],
      [end, 0.45],
    ],
    ...(bat ? { bat: bat.keys, onBat: bat.hold, batUntil: bat.until } : {}),
  };
};
