import type { BattedBallType } from "../pitchSimulation";
import type { BaseNumber, FieldPosition } from "./field";
import { roundTo } from "./playMath";
import type { Effort } from "./pursuit";
import type { PlayError, PlayOutcome, PlayResult } from "./resolveBallInPlay";
import type { RunnerMove } from "./runners";

export interface FielderRef {
  position: FieldPosition;
  playerId: string;
}

/**
 * What happened on the most recent ball in play, for anything that shows it.
 * Only the latest one is kept, and the numbers are rounded, so saves stay small.
 */
export interface BattedBallRecord {
  /** `State.pitchKey` before the pitch was resolved. */
  pitchKey: number;
  contact: BattedBallType;
  exitVelocity: number;
  launchAngle: number;
  /** Degrees from center field: + toward right field, ±45 the foul lines. */
  angle: number;
  /** Feet from home plate to where it came down, or left the park. */
  distance: number;
  /** Seconds in the air. */
  hangTime: number;
  outcome: PlayOutcome;
  /** Who ended up with the ball. Null for a home run. */
  fielder: FielderRef | null;
  effort: Effort | null;
  caught: boolean;
  /** Where and when the fielder got the ball, in feet and seconds. */
  fieldedAt: { x: number; y: number; time: number } | null;
  missedDive: FielderRef | null;
  error: PlayError | null;
  /**
   * Where the runners and the batter ended up, lead runner first and the batter last.
   * `outAt` is the base of the out, and is missing when the ball was caught.
   */
  moves: Array<RunnerMove & { outAt?: BaseNumber }>;
  /** Throws to a base, in order. Margin is how early the ball was, in seconds. */
  plays: Array<{ base: BaseNumber; margin: number }>;
}

const withOutBase = (move: RunnerMove, caught: boolean): BattedBallRecord["moves"][number] =>
  move.to === "out" && !caught ? { ...move, outAt: (move.from + 1) as BaseNumber } : move;

export const toBattedBallRecord = (
  play: PlayResult,
  { contact, pitchKey }: { contact: BattedBallType; pitchKey: number },
): BattedBallRecord => {
  const { launch, flight, fielded } = play;
  return {
    pitchKey,
    contact,
    exitVelocity: roundTo(launch.exitVelocityMph, 1),
    launchAngle: roundTo(launch.launchAngle, 1),
    angle: roundTo(launch.angle, 1),
    distance: roundTo(flight.distance, 0),
    hangTime: roundTo(flight.hangTime, 2),
    outcome: play.outcome,
    fielder: fielded
      ? { position: fielded.fielder.position, playerId: fielded.fielder.playerId }
      : null,
    effort: fielded?.effort ?? null,
    caught: fielded?.caught ?? false,
    fieldedAt: fielded
      ? {
          x: roundTo(fielded.spot.x, 0),
          y: roundTo(fielded.spot.y, 0),
          time: roundTo(fielded.time, 2),
        }
      : null,
    missedDive: fielded?.missedDive
      ? { position: fielded.missedDive.position, playerId: fielded.missedDive.playerId }
      : null,
    error: play.error,
    moves: play.moves.map((move) => withOutBase(move, fielded?.caught ?? false)),
    plays: play.plays.map(({ base, margin }) => ({ base, margin: roundTo(margin, 2) })),
  };
};
