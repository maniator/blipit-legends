import { coachSpot, HOME } from "@feat/broadcast/field/geometry";
import { yawToward } from "@feat/broadcast/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { Assembly } from "./assemble";
import { SETS_OFF, STROLL, walkOut } from "./coachWalk";
import { wayIn } from "./dugoutWay";
import { keepApart } from "./keepApart";
import { routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";

/** Seconds after contact before a coach can tell where the ball is headed. */
const READS_IT = 1.5;

interface CoachOptions {
  kind: Assembly["kind"];
  ready: number;
  contactAt: number | null;
  /** When the play is over and the side may leave the field. */
  over: number;
}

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
    const route = walkingOut ? walkOut(team, base, ready) : [post];
    const metres = routeLength(route);
    const yaw = yawToward(post, HOME);
    const coach = draft.add({
      role: `coach_${base}`,
      team,
      playerId: null,
      at: route[0],
      yaw,
      side: "R",
      equipment: { glove: "none", head: "cap" },
      idle: "stand",
    });
    if (metres > 0.5)
      coach.go({ t0: SETS_OFF, t1: SETS_OFF + metres / STROLL, via: route.slice(1), yaw });

    if (base === "third" && contactAt !== null && event.kind === "pitch") {
      const running = event.moves.filter(({ from, to }) => from !== to && from !== 2);
      if (event.result === "homerun")
        coach.play("celebrate", draft.revealAt + 0.4, "stand", { longest: 3 });
      else if (running.some(({ to }) => to === "home"))
        coach.play("coach_wave", contactAt + READS_IT);
      else if (running.some(({ to }) => to === 2))
        coach.play("coach_stop", contactAt + READS_IT + 1);
    }
    if (event.endsHalf) {
      const t0 = Math.max(over + 0.5, coach.idleFrom);
      const via = wayIn(team, `coach_${base}`);
      const t1 = t0 + routeLength([post, ...via]) / STROLL;
      coach.go({ t0, t1, via });
      coach.hide(t1);
    }
  }
  keepApart(draft.actors.values(), {
    until: ready,
    movable: (role, motion) =>
      /^(coach|exit)_/.test(role) ||
      (role === "batter" ? motion !== "bat_walk" : !walkingOut && !role.startsWith("runner")),
  });
};
