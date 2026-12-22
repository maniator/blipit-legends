import { hand } from "../arms";
import { lerp, smooth } from "../vec";
import { FINISH, PITCHER } from "./batting";
import { BAT_REST, batWithChest, gesture } from "./neutral";
import type { AuthoredClip, ClipBuilder } from "./shared";
import { sprintStart } from "./sprint";

type Row = readonly number[];

/** Seconds from the end of a follow-through until someone stands with the bat on the shoulder. */
export const RECOVERY = 0.95;
/** Until then the bat stays behind the shoulder; from the second on it lies on it. */
const LET_GO = 0.3;

const mixRows = (a: Row, b: Row, k: number): number[] => a.map((v, i) => lerp(v, b[i], k));

/**
 * The way back from a follow-through. The trunk unwinds and carries arms and bat round in front
 * of it: set to where they end up without it, the arms would go straight through the chest.
 */
const unwound = (k: number) => {
  const trunk = {
    pelvis: mixRows(FINISH.pelvis, BAT_REST.pelvis, k),
    hips: mixRows(FINISH.hips, BAT_REST.hips, k),
    chest: mixRows(FINISH.chest, BAT_REST.chest, k),
  };
  const bat = mixRows(
    batWithChest(FINISH.bat, FINISH, trunk),
    batWithChest(BAT_REST.bat as Row, BAT_REST, trunk),
    k,
  );
  return { ...trunk, bat };
};

/** Everything a recovery adds to a gesture whose follow-through ends at `t0`. */
export const recovery = (t0: number) => {
  const steps = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
  const rows = steps.map((share) => ({
    t: t0 + share * RECOVERY,
    ...unwound(smooth(share / 0.95)),
  }));
  const { footL, footR } = BAT_REST;
  return {
    pelvis: rows.map(({ t, pelvis }) => [t, ...pelvis]),
    hips: rows.map(({ t, hips }) => [t, ...hips]),
    chest: rows.map(({ t, chest }) => [t, ...chest]),
    bat: rows.map(({ t, bat }) => [t, ...bat]),
    footR: [
      [t0 + 0.05, ...FINISH.footR],
      [t0 + 0.22, -0.28, 0.05, 0.05, 30, 26],
      [t0 + 0.4, ...footR],
    ],
    footL: [
      [t0 + 0.42, ...FINISH.footL],
      [t0 + 0.62, 0.34, 0.06, 0.07, 34, 14],
      [t0 + 0.82, ...footL],
    ],
    armR: [[t0 + 0.5, hand("r", [0.12, -0.36, 0.2], { elbow: [0.6, -0.8, -0.4] })]] as const,
    onBat: [
      [t0 + 0.1, 1, 1],
      [t0 + LET_GO + 0.15, 1, 0],
    ],
    gripR: [
      [t0 + 0.1, 1],
      [t0 + 0.4, 0.4],
    ],
  };
};

const FOLLOWED: Pick<AuthoredClip, "armL" | "armR"> = {
  armL: [[0, hand("l", [0.1, 0, 0.25], { elbow: [0.35, -1, 0.35] })]],
  armR: [[0, hand("r", [-0.3, 0, 0.3], { elbow: [0.3, -1, 0.2] })]],
};

/** After a swing that put nothing in play: unwinds and lets the bat down onto the shoulder. */
export const batRecover: ClipBuilder = () => {
  const { armR, ...rest } = recovery(0);
  return gesture({
    from: {
      ...FINISH,
      look: [14, 2.5, 5],
      armL: FOLLOWED.armL[0][1],
      armR: FOLLOWED.armR[0][1],
      onBat: [1, 1],
    },
    to: BAT_REST,
    duration: RECOVERY,
    ...rest,
    armR: [...armR],
    sway: 0,
    look: [[0.35, ...PITCHER]],
  });
};

/** Out of the box from a bunt: the top hand lets go and the bat is laid down on the way. */
export const batBuntRun: ClipBuilder = ({ side }) =>
  sprintStart({
    heading: side === "R" ? 47 : 133,
    from: {
      pelvis: [0.05, 0.8, 0],
      hips: [58, 16, 0],
      chest: [12, 12, 2],
      footL: [0.36, 0, 0, 62, 0],
      footR: [-0.36, 0, 0.09, 52, 32],
      armL: hand("l", [0.05, -0.3, 0.3], { elbow: [0.7, -0.7, -0.2] }),
      armR: hand("r", [0.05, -0.2, 0.4], { elbow: [0.6, -0.8, -0.2] }),
    },
    delay: 0.1,
    build: 0.7,
    first: "R",
    plants: [0.36, 0.65, 0.93, 1.2],
    through: [0.4, hand("l", [0.16, -0.4, 0.1], { elbow: [0.4, -0.4, -0.8], turn: 60 })],
    bat: {
      until: 0.3,
      keys: [
        [0, 0.12, 0.86, 0.34, 0.3, 0.3, 0.88, 0.42],
        [0.16, 0.32, 0.8, 0.36, 0.4, -0.1, 0.9, 0.42],
        [0.32, 0.52, 0.72, 0.4, 0.3, -0.5, 0.8, 0.42],
      ],
      hold: [
        [0, 1, 1],
        [0.02, 1, 0.9],
        [0.16, 1, 0],
        [0.26, 1, 0],
        [0.42, 0, 0],
      ],
    },
  });
