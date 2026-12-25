import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { coachSpot, HOME } from "@blipit/scene3d/field/geometry";
import { yawToward } from "@blipit/scene3d/field/geometry";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "./actorDraft";
import type { Assembly } from "./assemble";
import { SETS_OFF, STROLL, walkOut } from "./coachWalk";
import { wayOff } from "./dugoutWay";
import { keepApart } from "./keepApart";
import { routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";

/** Seconds after contact before a coach can tell where the ball is headed. */
const READS_IT = 1.5;

interface CoachOptions {
  kind: Assembly["kind"];
  stage: Stage | null;
  ready: number;
  /** Picks them up on the way if time is short. */
  edits: boolean;
  contactAt: number | null;
  /** When the play is over and the side may leave the field. */
  over: number;
}

interface CoachSpot {
  team: 0 | 1;
  base: "first" | "third";
  at: GroundPoint;
  /** Where they are about to go. */
  to?: GroundPoint;
}

const addCoach = (draft: ScriptDraft, { team, base, at, to }: CoachSpot): ActorDraft =>
  draft.add({
    role: `coach_${base}`,
    team,
    playerId: null,
    at,
    yaw: to ? yawToward(at, to) : yawToward(coachSpot(base), HOME),
    side: "R",
    equipment: { glove: "none", head: "cap" },
    idle: "stand",
  });

/** Between two plays, such as during a substitution, they stay where they are. */
export const keepCoaches = (draft: ScriptDraft, team: 0 | 1): void => {
  for (const base of ["first", "third"] as const)
    addCoach(draft, { team, base, at: coachSpot(base) });
};

/**
 * The batting side's coaches in their boxes. They walk out with their team, send runners on or
 * hold them up, and leave when the side is retired. Their signals follow the running, which
 * viewers can already see, and never announce how it ends.
 */
export const postCoaches = (
  draft: ScriptDraft,
  event: PlayEvent,
  { kind, stage, ready, edits, contactAt, over }: CoachOptions,
): void => {
  const team = event.battingTeam;
  // They are in their boxes already, or the broadcast joins the game here.
  const walkingOut = stage ? stage.coaches !== team : kind === "first_pitch";
  for (const base of ["first", "third"] as const) {
    const post = coachSpot(base);
    const { route, seconds } = walkingOut
      ? walkOut(team, base, { ready, edits })
      : { route: [post], seconds: 0 };
    const metres = routeLength(route);
    const yaw = yawToward(post, HOME);
    const coach = addCoach(draft, { team, base, at: route[0], to: route[1] });
    if (metres > 0.5) coach.go({ t0: SETS_OFF, t1: SETS_OFF + seconds, via: route.slice(1), yaw });

    if (base === "third" && contactAt !== null && event.kind === "pitch") {
      const running = event.moves.filter(({ from, to }) => from !== to && from !== 2);
      if (event.result === "homerun") coach.play("celebrate", draft.revealAt + 0.4, "stand", 3);
      else if (running.some(({ to }) => to === "home"))
        coach.play("coach_wave", contactAt + READS_IT);
      else if (running.some(({ to }) => to === 2))
        coach.play("coach_stop", contactAt + READS_IT + 1);
    }
    if ("endsHalf" in event && event.endsHalf) {
      const t0 = Math.max(over + 0.5, coach.idleFrom);
      const via = wayOff(team, `coach_${base}`);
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
