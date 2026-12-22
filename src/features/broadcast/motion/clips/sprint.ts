import { type ArmGoal } from "../arms";
import type { ArmKey } from "../clip";
import { gaitFrame, pumpArm, RUN } from "../gait";
import type { Keys } from "../tracks";
import { DEG, lerp } from "../vec";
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

const TOP_SPEED = 8.2;
const TIME_CONSTANT = 0.8;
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

  for (let t = 0.06; t < end - 0.04; t += 0.08) {
    const [x, z] = spot(travel(t), 0);
    const settle = Math.min(1, t / 0.3);
    pelvis.push([t, x, lerp(from.pelvis[1], lerp(0.83, 0.915, grow(t)), settle), z]);
  }
  plants.forEach((t, i) => {
    const g = grow(t);
    const sign = foot === "L" ? 1 : -1;
    const width = lerp(0.1, RUN.width, g) * sign;
    const [x, z] = spot(travel(t) + lerp(0.1, RUN.strike, g), width);
    const previous = i >= 2 ? plants[i - 2] : null;
    // The rear foot leaves the ground just as, or a moment after, the other one lands... then flies.
    const off =
      previous === null ? (i === 0 ? 0.1 : plants[0] + 0.07) : previous + lerp(0.17, 0.12, g);
    const track = feet[foot];
    const last = track[track.length - 1];
    const planted = last.slice(1);
    const air = t - off;
    const toe = i < 1 ? 40 : 62;
    if (off - 0.08 > last[0]) track.push([off - 0.08, ...planted]);
    // The heel peels up over the planted ball of the foot, turning toward the run.
    track.push([off, planted[0], planted[1], planted[2], lerp(planted[3], heading, 0.7), toe]);
    const start = [planted[0], planted[2]];
    const mid = (f: number, h: number, lift: number, ahead: number): number[] => [
      off + air * f,
      lerp(start[0], x, ahead),
      h * lerp(0.35, 1, g),
      lerp(start[1], z, ahead),
      heading,
      lift,
    ];
    track.push(mid(0.3, 0.42, 82, 0.3), mid(0.62, 0.42, 50, 0.72), mid(0.86, 0.14, 12, 0.97));
    track.push([t, x, 0, z, heading + sign * 4, lerp(16, 6, g)]);
    // Opposite arm and leg; shoulders turn against the hips.
    const lean = lerp(33, RUN.lean, Math.sqrt(g));
    const turn = foot === "L" ? 1 : -1;
    hips.push([t, heading - RUN.hipTurn * turn, lean * 0.7, 0]);
    chest.push([t, RUN.hipTurn * 2.1 * turn, lean * 0.45, 0]);
    if (i > 0) {
      const passing = (plants[i - 1] + t) / 2;
      armL.push([passing, pumpArm("l", RUN, 0, 1)]);
      armR.push([passing, pumpArm("r", RUN, 0, 1)]);
    }
    if (t > (plan.through?.[0] ?? 0)) armL.push([t, pumpArm("l", RUN, -turn, 1)]);
    armR.push([t, pumpArm("r", RUN, turn, 1)]);
    foot = other[foot];
  });
  const finish = travel(end);
  const [ex, ez] = spot(finish, 0);
  const [nx, nz] = spot(travel(end + 0.08), 0);
  // One key past the end keeps the runner at speed through the last frame.
  pelvis.push(
    [end, ex, RUN.pelvisHeight - 0.02, ez],
    [end + 0.08, nx, RUN.pelvisHeight - 0.02, nz],
  );
  // The foot in the air at the end is where the running gait has it half a cycle on.
  const rear = feet[foot];
  const planted = rear[rear.length - 1].slice(1);
  const off = plants[plants.length - 2] + 0.1;
  const gaitFoot = (ahead: number) =>
    gaitFrame(RUN, { travelled: ahead, speed: RUN.speed, style: 0.5 }).footR;
  const airborne = (t: number): number[] => {
    const { ball, pitch } = gaitFoot(travel(t) - finish);
    const [x, z] = spot(travel(t) + ball[2], ball[0]);
    return [t, x, ball[1], z, heading, pitch / DEG];
  };
  rear.push(
    [off - 0.08, ...planted],
    [off, planted[0], 0, planted[2], heading, 62],
    airborne(end),
    // Already swinging through, as the gait continues it.
    airborne(end + 0.05),
  );
  const reachFar = 40;
  return {
    duration: end,
    loop: false,
    markers: {},
    exit: { x: ex, z: ez, yaw: heading * DEG },
    pelvis,
    hips,
    chest,
    look: [
      [0, dx * reachFar, 1.5, dz * reachFar],
      [end, dx * reachFar, 1.5, dz * reachFar],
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
      [0, bat ? 1 : 0.4],
      [end, 0.45],
    ],
    ...(bat ? { bat: bat.keys, onBat: bat.hold, batUntil: bat.until } : {}),
  };
};
