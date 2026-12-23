import { getMotionInfo } from "@blipit/scene3d/motion";
import { gameBallShows } from "@blipit/scene3d/timeline/sampling";
import type { ActorSegment, ActorTrack, BallSegment } from "@blipit/scene3d/timeline/types";

/** Hands and ball agree: nobody works a ball they don't have, and fingers close only on a real one. */

interface Balls {
  ball: BallSegment[];
  spareBalls: BallSegment[][];
}

/** When the ball is out of the glove while it is rubbed up, or null if there is none to rub. */
const rubbedIn = (
  { motion, t0, t1, offset }: ActorSegment,
  ball: readonly BallSegment[],
): readonly [number, number] | null => {
  const { touch = 0, release = 0 } = getMotionInfo(motion).markers;
  const [from, to] = [t0 - offset + touch, t0 - offset + release];
  const inGlove = ball.some(
    (s) => s.kind === "held" && s.by === "P" && s.hand === "glove" && s.t0 <= t0 && s.t1 >= to,
  );
  return inGlove && from >= t0 && to <= t1 ? [from, to] : null;
};

/** Into the bare hand and back into the glove, within the time it was held in the glove. */
const takeOut = (
  ball: readonly BallSegment[],
  [from, to]: readonly [number, number],
): BallSegment[] =>
  ball.flatMap((s): BallSegment[] =>
    s.kind === "held" && s.t0 <= from && s.t1 >= to
      ? [
          { ...s, t1: from },
          { ...s, t0: from, t1: to, hand: "throwing" },
          { ...s, t0: to },
        ]
      : [s],
  );

export const handleBall = (
  actors: readonly ActorTrack[],
  { ball, spareBalls }: Balls,
): Balls & { actors: ActorTrack[] } => {
  let played = ball;
  let spares = spareBalls;
  /** Takes out whichever ball is seen: the game ball stays hidden while warming up with another. */
  const rub = (segment: ActorSegment): boolean => {
    for (const [n, spare] of spares.entries()) {
      const span = rubbedIn(segment, spare);
      if (!span) continue;
      spares = spares.with(n, takeOut(spare, span));
      return true;
    }
    const span = rubbedIn(segment, played);
    if (!span || !span.every((t) => gameBallShows({ spareBalls }, t))) return false;
    played = takeOut(played, span);
    return true;
  };
  const settled = actors.map((track) => ({
    ...track,
    segments: track.segments.map((segment): ActorSegment => {
      if (segment.motion !== "pitch_rub") return segment;
      return rub(segment) ? segment : { ...segment, motion: "stand", offset: 0 };
    }),
  }));
  const held = [played, ...spares].flat();
  return {
    ball: played,
    spareBalls: spares,
    actors: settled.map((track) => ({
      ...track,
      ballInHand: held.flatMap((s) =>
        s.kind === "held" && s.by === track.role && s.hand === "throwing"
          ? [[s.t0, s.t1, s.grip] as const]
          : [],
      ),
    })),
  };
};
