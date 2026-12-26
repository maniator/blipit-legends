import type { Vec3 } from "../../field/geometry";
import { contactOf } from "../../timeline/contact";
import { gameBallShows, sampleBall, sampleRoot } from "../../timeline/sampling";
import type { ActorRole, BallSegment, PlayScript } from "../../timeline/types";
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
/** The same for somebody who walks somewhere, and does not just shift about on the spot. */
const WALKING = 0.7;
/** Seconds after which a ball that somebody holds, or that is out of play, is old news. */
const OLD_NEWS = 1.5;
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
export const BETWEEN: Vec3 = [0, 1, -9];
/** They have the pitcher in front of them. */
const FACES_PITCHER = /^(batter|on_deck|C|ump_plate|runner_\d)$/;

const turn = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
const within = (value: number, reach: number): number => Math.min(reach, Math.max(-reach, value));

/** When there is a ball to follow: from contact, or from the catcher's throw on a steal. */
export const liveFrom = (script: PlayScript): number => {
  const { event, ball } = script;
  if (event.kind === "steal") {
    const caught = ball.findIndex(
      (part, i) => part.kind === "held" && part.by === "C" && ball[i - 1]?.kind === "flight",
    );
    return ball[caught]?.t1 ?? Infinity;
  }
  return contactOf(script) + NOTICE;
};

const partAt = ({ ball }: PlayScript, time: number): number =>
  ball.findLastIndex(({ t0 }, i) => i === 0 || t0 <= time);

const travels = (part: BallSegment | undefined): boolean =>
  part?.kind === "flight" || part?.kind === "roll";

/** Whether the ball has come to rest a while ago, in a hand or out of play. */
const isOldNews = (script: PlayScript, time: number): boolean => {
  const { ball } = script;
  let since = partAt(script, time);
  if (since < 0 || travels(ball[since])) return false;
  while (since > 0 && !travels(ball[since - 1])) since--;
  return time > ball[since]!.t0 + OLD_NEWS;
};

const isBattery = (role: ActorRole): boolean => role === "P" || role === "C";

/**
 * Whether somebody is throwing the ball to this person, as round the infield after an out. The
 * pitcher and the catcher have each other in front of them already, on every pitch.
 */
const isThrownTo = (script: PlayScript, time: number, role: ActorRole): boolean => {
  const { ball } = script;
  const now = partAt(script, time);
  const [from, to] = [ball[now - 1], ball[now + 1]];
  if (ball[now]?.kind !== "flight" || to?.kind !== "held" || to.by !== role) return false;
  return from?.kind === "held" && !(isBattery(from.by) && isBattery(role));
};

/** The hitter on the way round the bases, for once the ball is out of the park. */
const trotting = ({ actors }: PlayScript, time: number): Vec3 | null => {
  const track = actors.find(({ role }) => role === "batter");
  if (!track || time > track.visible[1]) return null;
  const { at, speed } = sampleRoot(track, time);
  return speed > WALKING ? [at[0], PITCHER[1], at[1]] : null;
};

export interface Looking {
  gaze: Gaze;
  /** A ball that has to stay in the picture, however quickly it moves. */
  ball: Vec3 | null;
}

export const lookOf = (
  script: PlayScript,
  time: number,
  { role, eye, head }: { role: ActorRole; eye: Vec3; head: HeadPlace },
): Looking => {
  const { moving, facing, walks } = head;
  const pace = Math.hypot(...moving);
  const running = pace > ON_THE_WAY;
  const leaving = pace > (walks ? WALKING : ON_THE_WAY);
  const ahead: Gaze = { yaw: leaving ? Math.atan2(...moving) : facing, pitch: LEVEL };
  const live = time >= liveFrom(script);
  const old = isOldNews(script, time);
  const gone = old && script.ball[partAt(script, time)]?.kind === "dead";
  // Nobody walks off looking back at a ball that somebody else has.
  const follows = live ? !gone && !(old && leaving) : isThrownTo(script, time, role);
  const known = follows && gameBallShows(script, time) ? sampleBall(script, time) : null;
  const own = known !== null && Math.hypot(...known.map((v, i) => v - eye[i])) < OWN_BALL;
  const ball = own ? null : known;
  const toBall = ball && gazeAt(eye, ball);
  const runs = role === "batter" || role.startsWith("runner");

  const trot = gone && role !== "batter" ? trotting(script, time) : null;

  let gaze: Gaze;
  if (toBall && runs && running)
    // Eyes on the way ahead, with the ball at the edge of the picture.
    gaze = { yaw: ahead.yaw + within(turn(toBall.yaw - ahead.yaw), GLANCE), pitch: LEVEL };
  else if (toBall) gaze = toBall;
  else if (own || leaving) gaze = ahead;
  else if (trot) gaze = gazeAt(eye, trot);
  else if (role.startsWith("bench") || role.startsWith("exit")) gaze = gazeAt(eye, BETWEEN);
  else gaze = gazeAt(eye, FACES_PITCHER.test(role) ? PITCHER : PLATE);

  return {
    gaze: {
      yaw: facing + within(turn(gaze.yaw - facing), OVER_SHOULDER),
      pitch: Math.min(PITCH.up, Math.max(PITCH.down, gaze.pitch)),
    },
    ball: runs && running ? null : ball,
  };
};
