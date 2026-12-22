import type { Vec3 } from "@feat/broadcast/field/geometry";
import { groundHeight } from "@feat/broadcast/field/ground";
import { contactOf } from "@feat/broadcast/timeline/contact";
import { sampleActor, sampleBall, toWorld } from "@feat/broadcast/timeline/sampling";
import type { PlayScript, Shot } from "@feat/broadcast/timeline/types";

import { castPlanned, castReplay } from "./casting";
import type { Framing, ShotContext } from "./shots";
import { frameShot } from "./shots";
import type { Station } from "./stations";

/**
 * How a person works a camera. They see a play coming, so they ease into a move before it starts
 * and out of it as it ends. Averaging what the shot should show over a moment around `time` does
 * exactly that, and gives the same picture whatever the frame rate.
 */

/** Seconds before and after now that shape the present aim. */
const BEHIND = 0.6;
const AHEAD = 0.75;
/** Samples sit at fixed moments, so each is worked out once and none ever pops in or out. */
const EVERY = 0.1;
/** Seconds after contact until an operator is on top of the play. */
const CATCHES_UP = 3;
/** Close cameras set up for where a player is about to face and then hold that side. */
const SETTLES = 1.2;
/** Picture heights a second the view may slide by before the lens opens up. */
const COMFORTABLE = 2;
/** A slow push from head to toe up to the waist: seconds before it starts, and that it takes. */
const PUSH = { wait: 0.7, takes: 2.6 };
/** A camera with less time than this left after contact holds its picture and lets the cut come. */
const WORTH_FOLLOWING = 1;

export interface Assignment {
  script: PlayScript;
  shot: Shot;
  /** When the next camera takes over. */
  until: number;
  upright: boolean;
  /** Cut to at `shot.t`: nothing before that moment is this camera's business. */
  fresh: boolean;
  /** Seen before, so everybody knows what is coming. */
  again: boolean;
}

/** With this long left once a ball is among the fans, the lens closes in on whoever got it. */
const WORTH_CLOSING_IN = 1.5;
const FANS = [8, 4.8] as const;

/** Where a ball came down in the seats, once it has, if the camera stays long enough to look. */
const catchAt = ({ script, shot, until }: Assignment, time: number): Vec3 | null => {
  const follows =
    shot.subject === "ball" || shot.kind === "center_field" || shot.kind === "behind_pitcher";
  const last = follows && script.ball.findLast(({ t0 }) => t0 <= time);
  if (!last || last.kind !== "dead" || last.at[1] < 1) return null;
  return until > last.t0 + WORTH_CLOSING_IN ? last.at : null;
};

/** Where the ball is, or was last seen: a foul in the seats is gone but the camera stays with it. */
const ballAt = (script: PlayScript, time: number): Vec3 | null => {
  const contact = contactOf(script);
  for (let t = time; t > contact; t -= EVERY) {
    const ball = sampleBall(script, t);
    if (ball) return ball;
  }
  return sampleBall(script, time);
};

/** How much of a closing move is still to come, 1 to 0. */
const openingAt = ({ opens, t }: Shot, time: number): number => {
  if (!opens) return 0;
  const k = Math.min(1, Math.max(0, (time - t - PUSH.wait) / PUSH.takes));
  return 1 - k * k * (3 - 2 * k);
};

const contextAt = (
  { script, shot, until, upright }: Assignment,
  { time, station }: { time: number; station: Station | undefined },
): ShotContext => {
  const ball = ballAt(script, time);
  const contact = contactOf(script);
  const actor = script.actors.find((a) => a.role === shot.subject);
  // The body, not the spot it is planned from: a batter stepping out leaves that behind.
  const frame = actor && sampleActor(actor, time);
  const body = frame && toWorld(frame.root, frame.scale, frame.pose.pelvis);
  return {
    subject: shot.subject === "ball" ? ball : body ? [body[0], 0.9, body[2]] : null,
    person: Boolean(body),
    hips: body ? body[1] - groundHeight(body[0], body[2]) : undefined,
    subjectYaw: actor ? sampleActor(actor, shot.t + SETTLES).root.yaw : 0,
    ball,
    ballLive: time > contact + 0.15 && until > contact + WORTH_FOLLOWING,
    focus: shot.focus ?? null,
    pitchX: shot.pitchX,
    battingTeam: script.event.battingTeam,
    upright,
    station,
    size: shot.size,
    opening: openingAt(shot, time),
  };
};

/** The framings one camera has worked out for its present assignment, by sample number. */
export class Operator {
  private readonly framings = new Map<number, Framing>();
  private readonly station: Station | undefined;

  constructor(private readonly assignment: Assignment) {
    const { script, shot, until, fresh } = assignment;
    const planned = fresh ? script.shots.indexOf(shot) : -1;
    this.station = planned >= 0 ? castPlanned(script, planned) : castReplay(script, shot, until);
  }

  private framing(sample: number): Framing {
    let framing = this.framings.get(sample);
    if (!framing) {
      const context = contextAt(this.assignment, {
        time: sample * EVERY,
        station: this.station,
      });
      framing = frameShot(this.assignment.shot.kind, context);
      const caught = catchAt(this.assignment, sample * EVERY);
      if (caught) framing = { ...framing, target: caught, span: FANS };
      this.framings.set(sample, framing);
    }
    return framing;
  }

  /**
   * The moment an operator is working toward. They read a play as it comes, but nobody knows that
   * a ball will be hit, let alone where: a camera on the pitch waits for contact and then catches
   * up. Moving any sooner would tell the viewer.
   */
  private reading(now: number): number {
    const { script, shot, again } = this.assignment;
    const contact = contactOf(script);
    if (again || shot.t >= contact || script.actors.some(({ role }) => role === shot.subject))
      return now;
    if (now <= contact) return Math.min(now, contact - AHEAD);
    const k = Math.min(1, (now - contact) / CATCHES_UP);
    return now - AHEAD * (1 - k * k * (3 - 2 * k));
  }

  /** What the camera shows at `time`, with its moves eased. */
  at(now: number): Framing {
    const time = this.reading(now);
    const { shot, until, fresh } = this.assignment;
    // What comes after the cut is the next camera's business.
    const last = Math.max(Math.floor(time / EVERY), Math.ceil(until / EVERY) - 1);
    const from = Math.max(time - BEHIND, fresh ? Math.min(shot.t, time) : -Infinity);
    const position = [0, 0, 0];
    const target = [0, 0, 0];
    // Averaged as ratios, so a lens opens as steadily as it closes.
    const span = [0, 0];
    let total = 0;
    let whole = false;
    let open = 0;
    for (let i = Math.ceil(from / EVERY); i * EVERY < time + AHEAD; i++) {
      const away = i * EVERY < time ? (time - i * EVERY) / BEHIND : (i * EVERY - time) / AHEAD;
      const weight = 0.5 + 0.5 * Math.cos(Math.PI * away);
      const framing = this.framing(Math.min(i, last));
      framing.position.forEach((v, axis) => (position[axis] += v * weight));
      framing.target.forEach((v, axis) => (target[axis] += v * weight));
      framing.span.forEach((v, axis) => (span[axis] += Math.log(v) * weight));
      const next = this.framing(Math.min(i + 1, last)).target;
      const slide = Math.hypot(...next.map((v, axis) => v - framing.target[axis])) / EVERY;
      open += Math.log(Math.max(1, slide / COMFORTABLE / framing.span[1])) * weight;
      whole ||= framing.whole === true;
      total += weight;
    }
    const mean = (sum: number) => sum / total;
    return {
      position: position.map(mean) as unknown as Vec3,
      target: target.map(mean) as unknown as Vec3,
      span: span.map((sum) => Math.exp(mean(sum + open))) as unknown as Framing["span"],
      whole,
    };
  }

  /** Still the right operator for this assignment. */
  serves({ script, shot, upright, fresh, again }: Assignment): boolean {
    const mine = this.assignment;
    return (
      mine.script === script &&
      mine.shot.t === shot.t &&
      mine.shot.kind === shot.kind &&
      mine.shot.subject === shot.subject &&
      mine.upright === upright &&
      mine.fresh === fresh &&
      mine.again === again
    );
  }
}
