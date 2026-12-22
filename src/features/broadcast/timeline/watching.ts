import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { BASES, DEFENSIVE_POSITIONS, distance } from "@feat/broadcast/field/geometry";
import { getMotionExit } from "@feat/broadcast/motion";
import type { MotionName } from "@feat/broadcast/motion/types";

import type { ActorDraft } from "./actorDraft";
import { spotAt } from "./keepApart";
import { offsetBy } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import type { ActorTrack } from "./types";

/** What fielders do with a play that is somebody else's: follow it, then let go of it. */

const WAITING = new Set<MotionName>(["stand", "field_ready", "catcher_crouch"]);
const TENSE = new Set<MotionName>(["field_ready", "field_watch"]);
/** Seconds to see where the ball is going. */
const REACT = 0.5;
/** Closer than this, whoever has the ball is already in view. */
const BESIDE = 4;
/** Closer to a bag than this, someone is there to guard it. */
const AT_BAG = 3;

/** Metres that runners need to go by somebody. */
const LANE = 1.2;
/** Where to go to let them: a step or two back or to a side, nearest first. */
const STEPS_ASIDE: readonly GroundPoint[] = [0.8, 1.4, 2].flatMap((r): GroundPoint[] => [
  [0, -r],
  [r, 0],
  [-r, 0],
  [0, r],
]);

/** Everyone answers a little apart from the others. */
const stagger = (i: number): number => ((i * 5) % 9) * 0.12;

const lastOf = ({ track }: ActorDraft) => track.segments[track.segments.length - 1];

/** Where to look for the ball: at whoever has it, or where it is coming down. */
const ballSpot = (draft: ScriptDraft, t: number): GroundPoint | null => {
  const now = draft.ball.find((segment) => t >= segment.t0 && t < segment.t1);
  if (!now) return null;
  if (now.kind === "held") return draft.get(now.by).where(t).at;
  const [x, , z] = now.kind === "dead" ? now.at : now.to;
  return [x, z];
};

/** Will a runner still come right by this place? */
const inLane = (draft: ScriptDraft, team: ActorTrack["team"], spot: GroundPoint, t: number) =>
  [...draft.actors.values()].some(({ track }) => {
    if (track.team === null || track.team === team) return false;
    for (let later = t; later < track.path[track.path.length - 1].t; later += 0.1)
      if (distance(spotAt(track.path, later), spot) < LANE) return true;
    return false;
  });

/** The nearest place out of every runner's way, or null if they block nobody. */
const asideFrom = (draft: ScriptDraft, actor: ActorDraft, t: number): GroundPoint | null => {
  const { at, yaw } = actor.where(t);
  const { team } = actor.track;
  if (!inLane(draft, team, at, t)) return null;
  const spots = STEPS_ASIDE.map(([x, z]) => offsetBy(at, yaw, x, z));
  return spots.find((spot) => !inLane(draft, team, spot, t)) ?? null;
};

/** Edges toward the ball, unless that is where a runner has to come through. */
const follow = (draft: ScriptDraft, actor: ActorDraft, t: number): void => {
  const aside = asideFrom(draft, actor, t);
  if (aside) {
    const { yaw } = actor.where(t);
    const t1 = t + 0.4 + distance(actor.where(t).at, aside) / 1.6;
    actor.go({ t0: t, t1, via: [aside], yaw, then: "field_watch" });
    return;
  }
  const { at, yaw } = actor.where(t);
  const { x, z } = getMotionExit("field_drift", { side: "R" });
  if (!inLane(draft, actor.track.team, offsetBy(at, yaw, x, z), t))
    actor.play("field_drift", t + 0.4, "field_watch");
};

/**
 * Fielders with nothing left to do turn to the ball and stay on their toes. Those far from it
 * edge toward it.
 */
export const watchPlay = (
  draft: ScriptDraft,
  { contactAt, until }: { contactAt: number; until: number },
): void => {
  DEFENSIVE_POSITIONS.forEach((position, i) => {
    const actor = draft.get(position);
    const last = lastOf(actor);
    const t = Math.max(contactAt + REACT, actor.arrival, last.t0) + stagger(i) / 2;
    if (!WAITING.has(last.motion) || t > until - 1) return;
    const ball = ballSpot(draft, t);
    if (!ball || distance(ball, actor.where(t).at) < 0.5) return;
    const far = distance(ball, actor.where(t).at) > BESIDE;
    const turned = far ? actor.face(t, ball) : t;
    actor.loop("field_watch", t);
    // Whoever guards a bag stays at it.
    const guards = BASES.some((bag) => distance(bag, actor.where(t).at) < AT_BAG);
    const free = last.motion === "field_ready" && !guards && position !== "P" && position !== "C";
    if (far && free && turned + 2 < until) follow(draft, actor, turned);
  });
};

/** They come up out of the crouch one after another once nothing is left to play for. */
export const standDown = (draft: ScriptDraft, t: number): void => {
  DEFENSIVE_POSITIONS.forEach((position, i) => {
    const actor = draft.actors.get(position);
    const at = t + stagger(i);
    if (actor && TENSE.has(lastOf(actor).motion) && lastOf(actor).t0 < at) actor.loop("stand", at);
  });
};
