import type { Vec3 } from "@feat/broadcast/field/geometry";
import { sampleActor, sampleBall, toWorld } from "@feat/broadcast/timeline/sampling";
import type { PlayScript, Shot } from "@feat/broadcast/timeline/types";

import type { Framing, ShotContext } from "./shots";
import { frameShot } from "./shots";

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
/** Close cameras set up for where a player is about to face and then hold that side. */
const SETTLES = 1.2;
/** Picture heights a second the view may slide by before the lens opens up. */
const COMFORTABLE = 2;

const contactTimes = new WeakMap<PlayScript, number>();
/** Last moment the ball leaves the bat, if it does, so cameras know when to follow it. */
const contactTime = (script: PlayScript): number => {
  let at = contactTimes.get(script);
  if (at === undefined) {
    const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"));
    contactTimes.set(script, (at = contact ? contact.t : Infinity));
  }
  return at;
};

export interface Assignment {
  script: PlayScript;
  shot: Shot;
  upright: boolean;
  /** Cut to at `shot.t`: nothing before that moment is this camera's business. */
  fresh: boolean;
}

/** Where the ball is, or was last seen: a foul in the seats is gone but the camera stays with it. */
const ballAt = (script: PlayScript, time: number): Vec3 | null => {
  const contact = contactTime(script);
  for (let t = time; t > contact; t -= EVERY) {
    const ball = sampleBall(script, t);
    if (ball) return ball;
  }
  return sampleBall(script, time);
};

const contextAt = ({ script, shot, upright }: Assignment, time: number): ShotContext => {
  const ball = ballAt(script, time);
  const actor = script.actors.find((a) => a.role === shot.subject);
  // The body, not the spot it is planned from: a batter stepping out leaves that behind.
  const frame = actor && sampleActor(actor, time);
  const body = frame && toWorld(frame.root, frame.scale, frame.pose.pelvis);
  return {
    subject: shot.subject === "ball" ? ball : body ? [body[0], 0.9, body[2]] : null,
    person: Boolean(body),
    // From the front, because behind a catcher there is always an umpire.
    subjectYaw:
      shot.subject === "C" ? Math.PI : actor ? sampleActor(actor, shot.t + SETTLES).root.yaw : 0,
    ball,
    ballLive: time > contactTime(script) + 0.15,
    focus: shot.focus ?? null,
    battingTeam: script.event.battingTeam,
    upright,
  };
};

/** The framings one camera has worked out for its present assignment, by sample number. */
export class Operator {
  private readonly framings = new Map<number, Framing>();

  constructor(private readonly assignment: Assignment) {}

  private framing(sample: number): Framing {
    let framing = this.framings.get(sample);
    if (!framing) {
      const context = contextAt(this.assignment, sample * EVERY);
      framing = frameShot(this.assignment.shot.kind, context);
      this.framings.set(sample, framing);
    }
    return framing;
  }

  /** What the camera shows at `time`, with its moves eased. */
  at(time: number): Framing {
    const { shot, fresh } = this.assignment;
    const from = Math.max(time - BEHIND, fresh ? Math.min(shot.t, time) : -Infinity);
    const position = [0, 0, 0];
    const target = [0, 0, 0];
    const span = [0, 0];
    let total = 0;
    let whole = false;
    let slid = 0;
    for (let i = Math.ceil(from / EVERY); i * EVERY < time + AHEAD; i++) {
      const away = i * EVERY < time ? (time - i * EVERY) / BEHIND : (i * EVERY - time) / AHEAD;
      const weight = 0.5 + 0.5 * Math.cos(Math.PI * away);
      const framing = this.framing(i);
      framing.position.forEach((v, axis) => (position[axis] += v * weight));
      framing.target.forEach((v, axis) => (target[axis] += v * weight));
      framing.span.forEach((v, axis) => (span[axis] += v * weight));
      const next = this.framing(i + 1).target;
      slid += Math.hypot(...next.map((v, axis) => v - framing.target[axis])) * weight;
      whole ||= framing.whole === true;
      total += weight;
    }
    const mean = (sum: number) => sum / total;
    const open = Math.max(1, mean(slid) / EVERY / COMFORTABLE / mean(span[1]));
    return {
      position: position.map(mean) as unknown as Vec3,
      target: target.map(mean) as unknown as Vec3,
      span: span.map((sum) => mean(sum) * open) as unknown as Framing["span"],
      whole,
    };
  }

  /** Still the right operator for this assignment. */
  serves({ script, shot, upright, fresh }: Assignment): boolean {
    const mine = this.assignment;
    return (
      mine.script === script &&
      mine.shot.t === shot.t &&
      mine.shot.kind === shot.kind &&
      mine.shot.subject === shot.subject &&
      mine.upright === upright &&
      mine.fresh === fresh
    );
  }
}
