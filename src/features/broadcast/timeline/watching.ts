import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { BASES, DEFENSIVE_POSITIONS, distance } from "@feat/broadcast/field/geometry";
import type { MotionName } from "@feat/broadcast/motion/types";

import type { ActorDraft } from "./actorDraft";
import { offsetBy } from "./route";
import type { ScriptDraft } from "./scriptDraft";

/** What fielders do with a play that is somebody else's: follow it, then let go of it. */

const WAITING = new Set<MotionName>(["stand", "field_ready", "catcher_crouch"]);
const TENSE = new Set<MotionName>(["field_ready", "field_watch"]);
/** Seconds to see where the ball is going. */
const REACT = 0.5;
/** Closer than this, whoever has the ball is already in view. */
const BESIDE = 4;
/** Closer to a bag than this, someone is there to guard it. */
const AT_BAG = 3;

/** Metres a fielder edges toward the ball, and how much room they leave whoever runs by. */
const DRIFT = 0.85;
const RUNNERS_ROOM = 1.2;

/** Whether anybody runs the bases past this spot from now on. */
const inTheWay = (draft: ScriptDraft, spot: GroundPoint, from: number): boolean =>
  [...draft.actors.values()].some(
    ({ track }) =>
      /^(batter|runner_)/.test(track.role) &&
      track.path.some(({ t, at }) => t >= from && distance(at, spot) < RUNNERS_ROOM),
  );

/** A step or two back, to a side or forward, for whoever stands where a runner comes through. */
const STEPS_ASIDE: readonly GroundPoint[] = [1, 1.6, 2.2].flatMap((r): GroundPoint[] => [
  [0, -r],
  [r, 0],
  [-r, 0],
  [0, r],
]);

/** Once the ball is gone, nobody stays in the way of the trot. Says whether they had to move. */
const letThrough = (draft: ScriptDraft, actor: ActorDraft, t: number): boolean => {
  const { at, yaw } = actor.where(t);
  if (!inTheWay(draft, at, t)) return false;
  const spot = STEPS_ASIDE.map(([x, z]) => offsetBy(at, yaw, x, z)).find(
    (aside) => !inTheWay(draft, aside, t),
  );
  if (!spot) return false;
  const t1 = t + 0.4 + distance(at, spot) / 1.6;
  actor.go({ t0: t, t1, via: [spot], yaw, then: "stand" });
  return true;
};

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
    const { at } = actor.where(t);
    if (!ball || distance(ball, at) < 0.5) return;
    const away = distance(ball, at);
    const far = away > BESIDE;
    const turned = far ? actor.face(t, ball) : t;
    actor.loop("field_watch", t);
    // Whoever guards a bag stays at it.
    const guards = BASES.some((bag) => distance(bag, at) < AT_BAG);
    const free = last.motion === "field_ready" && !guards && position !== "P" && position !== "C";
    if (!far || !free || turned + 2 >= until) return;
    if (letThrough(draft, actor, Math.max(turned, draft.revealAt))) return;
    const [x, z] = [0, 1].map((k) => at[k] + ((ball[k] - at[k]) * DRIFT) / away);
    if (!inTheWay(draft, [x, z], turned)) actor.play("field_drift", turned + 0.4, "field_watch");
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
