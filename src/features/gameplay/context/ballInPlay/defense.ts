import { AVERAGE_FIELDING, estimatedFielding } from "@shared/utils/fielding";

import type { FieldPosition, StartingSpotOptions } from "./field";
import { FIELD_POSITIONS, isOutfielder, startingSpot } from "./field";
import type { Point } from "./playMath";
import { clamp } from "./playMath";

/** A player in the field, with ratings as offsets from average (roughly -25 to 25). */
export interface Fielder {
  position: FieldPosition;
  /** Empty when nobody on the roster is known to play here. */
  playerId: string;
  spot: Point;
  /** Top running speed in feet per second. */
  sprint: number;
  /** Glove: first step, catching, dives and errors. */
  glove: number;
  /** Throwing speed in feet per second. */
  arm: number;
}

const OUT_OF_POSITION_PENALTY = 6;

/**
 * Feet per second at full speed. Rosters share a cap across three stats, so a
 * typical player sits below 60. That player should run at the big-league average
 * of 27.
 */
export const sprintSpeed = (speedMod: number): number => clamp(28 + speedMod * 0.09, 24, 30.5);

/** Until players have an arm rating, the position sets it. */
const ARM_FPS: Record<FieldPosition, number> = {
  P: 108,
  C: 112,
  "1B": 106,
  "2B": 108,
  "3B": 115,
  SS: 116,
  LF: 106,
  CF: 109,
  RF: 113,
};

export interface DefenderInput {
  playerId: string;
  /** Lineup position, such as "SS" or "DH". May be empty in old saves. */
  position: string;
  speedMod: number;
  /** 0-100, or undefined to use the player's estimate. */
  fielding?: number;
}

export interface DefenseInput extends StartingSpotOptions {
  lineup: DefenderInput[];
  pitcher: DefenderInput | null;
}

const isFieldPosition = (position: string): position is FieldPosition =>
  (FIELD_POSITIONS as readonly string[]).includes(position);

/**
 * Puts nine players on the field, one per position, whatever the lineup says.
 * Listed positions come first. Anyone left without a spot fills a gap, a little
 * out of place, and an average player with no name covers the rest.
 */
export const setDefense = ({ lineup, pitcher, ...situation }: DefenseInput): Fielder[] => {
  const assigned = new Map<FieldPosition, { player: DefenderInput; outOfPosition: boolean }>();
  if (pitcher) assigned.set("P", { player: pitcher, outOfPosition: false });

  const spare: DefenderInput[] = [];
  for (const player of lineup) {
    if (player.position === "DH") continue;
    if (
      isFieldPosition(player.position) &&
      player.position !== "P" &&
      !assigned.has(player.position)
    ) {
      assigned.set(player.position, { player, outOfPosition: false });
    } else {
      spare.push(player);
    }
  }
  for (const position of FIELD_POSITIONS) {
    if (position === "P" || assigned.has(position)) continue;
    const player = spare.shift();
    if (player) assigned.set(position, { player, outOfPosition: true });
  }

  return FIELD_POSITIONS.map((position) => {
    const entry = assigned.get(position);
    const player = entry?.player;
    const rating = player
      ? (player.fielding ?? estimatedFielding(player.playerId))
      : AVERAGE_FIELDING;
    return {
      position,
      playerId: player?.playerId ?? "",
      spot: startingSpot(position, situation),
      sprint: sprintSpeed(player?.speedMod ?? 0),
      glove:
        clamp((rating - AVERAGE_FIELDING) * 0.8, -25, 25) -
        (entry?.outOfPosition ? OUT_OF_POSITION_PENALTY : 0),
      arm: ARM_FPS[position],
    };
  });
};

/** Feet per second squared. A fielder reads the ball while speeding up. A runner just goes. */
const FIELDER_ACCELERATION = 15;
const RUNNER_ACCELERATION = 23;

const timeFromRest = (distance: number, sprint: number, acceleration: number): number => {
  if (distance <= 0) return 0;
  const buildUp = (sprint * sprint) / (2 * acceleration);
  if (distance <= buildUp) return Math.sqrt((2 * distance) / acceleration);
  return sprint / acceleration + (distance - buildUp) / sprint;
};

/** Seconds for a fielder to cover `distance` feet from a standing start. */
export const runningTime = (distance: number, sprint: number): number =>
  timeFromRest(distance, sprint, FIELDER_ACCELERATION);

/** Seconds for a base runner to cover `distance` feet from a standing start. */
export const baseRunningTime = (distance: number, sprint: number): number =>
  timeFromRest(distance, sprint, RUNNER_ACCELERATION);

/** Seconds before a fielder is moving the right way. */
export const firstStep = ({ position, glove }: Fielder): number => {
  const base =
    position === "P" ? 0.65 : position === "C" ? 0.6 : isOutfielder(position) ? 0.4 : 0.22;
  return Math.max(0.05, base - glove * 0.006);
};
