import type { Vec3 } from "@feat/broadcast/field/geometry";
import { gameBallShows, sampleBall } from "@feat/broadcast/timeline/sampling";
import type { ActorRole, PlayScript } from "@feat/broadcast/timeline/types";

import { type Gaze, gazeAt } from "../seat/gaze";
import type { HeadPlace } from "./head";

/**
 * What somebody on the field looks at. Goes only by what they could see themselves, so the view
 * never gives a play away before it happens.
 */

/** Seconds to look up and find the ball once it is hit. */
const NOTICE = 0.1;
/** Nearer than this, somebody has the ball themselves and looks where they mean to throw it. */
const OWN_BALL = 1.3;
/** Metres a second from which people look where they are going. */
const ON_THE_WAY = 1.5;
/** How far a runner turns the head from the way ahead to find the ball. */
const GLANCE = 0.9;
/** How far a head turns from the chest: over the shoulder, never through the neck. */
const OVER_SHOULDER = 1.75;
const PITCH = { down: -0.6, up: 1.1 };
/** A little down, as people hold their heads when they walk. */
const LEVEL = -0.07;

const PLATE: Vec3 = [0, 0.9, 0.3];
const PITCHER: Vec3 = [0, 1.55, -18.2];
/** From the dugout: the pitcher and the batter together. */
const BETWEEN: Vec3 = [0, 1, -9];
/** They have the pitcher in front of them. */
const FACES_PITCHER = /^(batter|on_deck|C|ump_plate|runner_\d)$/;

const turn = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const within = (value: number, reach: number): number => Math.min(reach, Math.max(-reach, value));

/** When there is a ball to follow: from contact, or from the catcher's throw on a steal. */
export const liveFrom = ({ event, cues, ball }: PlayScript): number => {
  if (event.kind === "steal") {
    const caught = ball.findIndex(
      (part, i) => part.kind === "held" && part.by === "C" && ball[i - 1]?.kind === "flight",
    );
    return ball[caught]?.t1 ?? Infinity;
  }
  const contact = cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"));
  return contact ? contact.t + NOTICE : Infinity;
};

export interface Looking {
  gaze: Gaze;
  /** A ball that has to stay in the picture, however quickly it moves. */
  ball: Vec3 | null;
  /** The play is on, so the view opens up. */
  live: boolean;
}

export const lookOf = (
  script: PlayScript,
  time: number,
  { role, eye, head }: { role: ActorRole; eye: Vec3; head: HeadPlace },
): Looking => {
  const { moving, facing } = head;
  const running = Math.hypot(...moving) > ON_THE_WAY;
  const ahead: Gaze = { yaw: running ? Math.atan2(...moving) : facing, pitch: LEVEL };
  const live = time >= liveFrom(script);
  const known = live && gameBallShows(script, time) ? sampleBall(script, time) : null;
  const own = known !== null && Math.hypot(...known.map((v, i) => v - eye[i])) < OWN_BALL;
  const ball = own ? null : known;
  const toBall = ball && gazeAt(eye, ball);
  const runs = role === "batter" || role.startsWith("runner");

  let gaze: Gaze;
  if (toBall && runs && running)
    // Eyes on the way ahead, with the ball at the edge of the picture.
    gaze = { yaw: ahead.yaw + within(turn(toBall.yaw - ahead.yaw), GLANCE), pitch: LEVEL };
  else if (toBall) gaze = toBall;
  else if (own || running) gaze = ahead;
  else if (role.startsWith("bench") || role.startsWith("exit")) gaze = gazeAt(eye, BETWEEN);
  else gaze = gazeAt(eye, FACES_PITCHER.test(role) ? PITCHER : PLATE);

  return {
    gaze: {
      yaw: facing + within(turn(gaze.yaw - facing), OVER_SHOULDER),
      pitch: Math.min(PITCH.up, Math.max(PITCH.down, gaze.pitch)),
    },
    ball: runs && running ? null : ball,
    live,
  };
};
