import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { coachSpot, distance, dugoutSpot, HOME } from "@feat/broadcast/field/geometry";
import { yawToward } from "@feat/broadcast/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { Assembly } from "./assemble";
import type { ScriptDraft } from "./scriptDraft";

const STROLL = 1.8;

/** Seconds after contact before a coach can tell where the ball is headed. */
const READS_IT = 1.5;

interface CoachOptions {
  kind: Assembly["kind"];
  ready: number;
  contactAt: number | null;
  /** When the play is over and the side may leave the field. */
  over: number;
}

const SETS_OFF = 0.3;

/** Short breaks pick coaches up on the way to their boxes. */
const walkOutFrom = (dugout: GroundPoint, post: GroundPoint, ready: number): GroundPoint => {
  const k = Math.min(1, (Math.max(0, ready - 2) * STROLL) / distance(dugout, post));
  return [post[0] + (dugout[0] - post[0]) * k, post[1] + (dugout[1] - post[1]) * k];
};

/** When the coach with the longer walk is between the mound and the plate, if ever. */
export const coachCrosses = (team: 0 | 1, ready: number): number | null => {
  const post = coachSpot(team === 1 ? "third" : "first");
  const from = walkOutFrom(dugoutSpot(team), post, ready);
  if (Math.sign(from[0]) === Math.sign(post[0])) return null;
  const share = from[0] / (from[0] - post[0]);
  return SETS_OFF + (distance(from, post) * share) / STROLL;
};

/**
 * The batting side's coaches in their boxes. They walk out with their team, send runners on or
 * hold them up, and leave when the side is retired. Their signals follow the running, which
 * viewers can already see, and never announce how it ends.
 */
export const postCoaches = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  { kind, ready, contactAt, over }: CoachOptions,
): void => {
  const team = event.battingTeam;
  const walkingOut = kind === "new_half" || kind === "stretch" || kind === "first_pitch";
  for (const base of ["first", "third"] as const) {
    const post = coachSpot(base);
    const dugout = dugoutSpot(team);
    const at = walkingOut ? walkOutFrom(dugout, post, ready) : post;
    const yaw = yawToward(post, HOME);
    const coach = draft.add({
      role: `coach_${base}`,
      team,
      playerId: null,
      at,
      yaw,
      side: "R",
      equipment: { glove: "none", head: "cap" },
      idle: "stand",
    });
    if (walkingOut && distance(at, post) > 0.5)
      coach.go({ t0: SETS_OFF, t1: SETS_OFF + distance(at, post) / STROLL, via: [post], yaw });

    if (base === "third" && contactAt !== null && event.kind === "pitch") {
      const running = event.moves.filter(({ from, to }) => from !== to && from !== 2);
      if (event.result === "homerun") coach.play("celebrate", draft.revealAt + 0.4);
      else if (running.some(({ to }) => to === "home"))
        coach.play("coach_wave", contactAt + READS_IT);
      else if (running.some(({ to }) => to === 2))
        coach.play("coach_stop", contactAt + READS_IT + 1);
    }
    if (event.endsHalf) {
      const t0 = Math.max(over + 0.5, coach.idleFrom);
      coach.go({ t0, t1: t0 + distance(post, dugout) / STROLL, via: [dugout] });
    }
  }
};
