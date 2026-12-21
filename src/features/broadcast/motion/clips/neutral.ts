import { hand } from "../arms";
import type { ArmKey, Clip } from "../clip";
import type { Keys } from "../tracks";
import { batArmL, batArmR, PITCHER, stance } from "./batting";
import { bareSafe, CROUCH, mittOut, SLOT, slotArmL, slotArmR } from "./catching";
import { HOME_LOOK, SET, setArmL, setArmR } from "./pitching";
import { LEAD, leadArmL, leadArmR } from "./running";
import type { AuthoredClip } from "./shared";
import {
  at,
  idleWaves,
  key,
  READY,
  readyArmL,
  readyArmR,
  STAND,
  standArmL,
  standArmR,
} from "./shared";

type Row = readonly number[];

/** A pose people come back to. Between-play gestures leave from one and arrive in another. */
export interface Neutral {
  pelvis: Row;
  hips: Row;
  chest: Row;
  look: Row;
  footL: Row;
  footR: Row;
  armL: ArmKey[1];
  armR: ArmKey[1];
  bat?: Row;
  /** How far each hand holds the bat. */
  onBat?: Row;
}

export const STANDING: Neutral = { ...STAND, armL: standArmL, armR: standArmR };
export const READIED: Neutral = { ...READY, armL: readyArmL, armR: readyArmR };
export const CROUCHED: Neutral = { ...CROUCH, armL: mittOut, armR: bareSafe };
export const SLOTTED: Neutral = { ...SLOT, armL: slotArmL, armR: slotArmR };
export const LEADING: Neutral = { ...LEAD, look: [3, 1.4, 14], armL: leadArmL, armR: leadArmR };
export const COME_SET: Neutral = { ...SET, look: HOME_LOOK, armL: setArmL, armR: setArmR };

/** Off duty with a bat: feet apart, one knee loose, shoulders dropped, the bat hanging. */
export const BAT_REST: Neutral = {
  pelvis: [-0.06, 0.962, 0],
  hips: [8, 5, -5],
  chest: [-5, 10, 6],
  look: STAND.look,
  footL: [0.22, 0, 0.2, 26, 0],
  footR: [-0.18, 0, 0.05, -18, 0],
  armL: hand("l", [0.14, -0.46, 0.12], { elbow: [0.5, -0.2, -1], turn: 15 }),
  armR: standArmR,
  bat: [0.27, 0.86, 0.2, -0.12, -0.72, 0.68],
  onBat: [1, 0],
};
export const inStance = (style: number): Neutral => ({
  ...stance(style),
  look: PITCHER,
  armL: batArmL,
  armR: batArmR,
  onBat: [1, 1],
});

interface Gesture {
  from: Neutral;
  /** Where it ends; the same neutral unless given. */
  to?: Neutral;
  /** Displacement of the origin by the end. */
  move?: readonly [x: number, z: number];
  duration: number;
  markers?: Clip["markers"];
  pelvis?: Keys;
  hips?: Keys;
  chest?: Keys;
  look?: Keys;
  footL?: Keys;
  footR?: Keys;
  armL?: readonly ArmKey[];
  armR?: readonly ArmKey[];
  gripL?: Keys;
  gripR?: Keys;
  bat?: Keys;
  onBat?: Keys;
  reach?: AuthoredClip["reach"];
  /** Seconds the last pose is held at the end. */
  settle?: number;
}

/** Fill in everything a gesture does not mention, so it leaves and arrives cleanly. */
export const gesture = (g: Gesture): AuthoredClip => {
  const { from, duration, to = from, move = [0, 0], settle = 0.05 } = g;
  const end = duration - settle;
  const rows = (mid: Keys | undefined, a: Row, b: Row): Keys => [
    key(0, a),
    ...(mid ?? []),
    key(end, b),
  ];
  const ground = (mid: Keys | undefined, a: Row, b: Row): Keys => [
    key(0, a),
    ...(mid ?? []),
    at(end, b, move[0], move[1]),
  ];
  const look = (row: Row): Row => [row[0] + move[0], row[1], row[2] + move[1]];
  const grip = (mid: Keys | undefined): Keys => (mid ? [[0, 0.4], ...mid, [end, 0.4]] : [[0, 0.4]]);
  const bats = from.bat && to.bat;
  return {
    duration,
    loop: false,
    markers: g.markers ?? {},
    reach: g.reach,
    exit: { x: move[0], z: move[1], yaw: 0 },
    pelvis: ground(g.pelvis, from.pelvis, to.pelvis),
    hips: rows(g.hips, from.hips, to.hips),
    chest: rows(g.chest, from.chest, to.chest),
    look: rows(g.look, from.look, look(to.look)),
    footL: ground(g.footL, from.footL, to.footL),
    footR: ground(g.footR, from.footR, to.footR),
    armL: [[0, from.armL], ...(g.armL ?? []), [end, to.armL]],
    armR: [[0, from.armR], ...(g.armR ?? []), [end, to.armR]],
    gripL: bats ? [[0, 1]] : grip(g.gripL),
    gripR: g.gripR
      ? grip(g.gripR)
      : bats
        ? [
            [0, from.onBat?.[1] ? 1 : 0.4],
            [end, to.onBat?.[1] ? 1 : 0.4],
          ]
        : grip(undefined),
    ...(bats
      ? {
          bat: ground(g.bat, from.bat as Row, to.bat as Row),
          onBat: rows(g.onBat, from.onBat as Row, to.onBat as Row),
        }
      : {}),
    waves: idleWaves(0.6),
  };
};

/** Evenly spaced repeats: rubbing, tapping, shaking the head. */
export const repeat = <T>(count: number, make: (i: number) => T[]): T[] =>
  Array.from({ length: count }, (_, i) => make(i)).flat();
