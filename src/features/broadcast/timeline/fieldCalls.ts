import type { DefensivePosition, GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { DEFENSIVE_POSITIONS, distance } from "@feat/broadcast/field/geometry";

import { contactOf } from "./contact";
import { bagSpot } from "./fielding";
import { sampleRoot } from "./sampling";
import type { BallSegment, Cue, PlayerCall, PlayScript } from "./types";

/**
 * What fielders shout to each other. All of it follows from what everybody can see at that
 * moment, somebody standing under the ball or a runner on the move, and never from how the play
 * ends.
 */

type Flight = Extract<BallSegment, { kind: "flight" }>;

/** Shorter in the air than this, nobody has time to call for it. */
const HANG = 3;
/** Metres from where it comes down within which a fielder plainly has it. */
const UNDER = 2;
/** Seconds before the ball comes down that a call may start, at the earliest and at the latest. */
const CALLS = { earliest: 2.4, latest: 1.3 };
/** A teammate this near, in metres, has to hear whose ball it is, and answers this much later. */
const NEARBY = 14;
const ANSWERS = 0.95;
const MOUTH = 1.7;
/** Seconds after the first step until somebody has seen the runner go. */
const NOTICED = 0.2;
/** Fielders of a slow ball in front of the plate, whom the catcher tells where to throw. */
const DIRECTED: ReadonlySet<string> = new Set(["P", "1B", "3B"]);
/** Seconds before the pickup that the catcher calls the base. */
const AHEAD = 0.5;
/** Metres from a bag within which a throw is meant for it. */
const AT_BAG = 3;

const placeOf = (
  { actors }: PlayScript,
  role: DefensivePosition,
  t: number,
): GroundPoint | null => {
  const actor = actors.find((a) => a.role === role);
  return actor ? sampleRoot(actor, t).at : null;
};

const shout = (
  script: PlayScript,
  by: DefensivePosition,
  { t, call }: { t: number; call: PlayerCall },
): Cue[] => {
  const spot = placeOf(script, by, t);
  if (!spot) return [];
  const at: Vec3 = [spot[0], MOUTH, spot[1]];
  return [{ t, kind: "player", call, by, at }];
};

/** Whoever is under a high ball claims it, and a teammate close by leaves it to them. */
const underIt = (script: PlayScript, ball: Flight): Cue[] => {
  if (ball.t1 - ball.t0 < HANG) return [];
  const down: GroundPoint = [ball.to[0], ball.to[2]];
  const nearest = (t: number) =>
    DEFENSIVE_POSITIONS.flatMap((role) => {
      const spot = placeOf(script, role, t);
      return spot ? [{ role, metres: distance(spot, down) }] : [];
    }).sort((a, b) => a.metres - b.metres);
  for (let t = ball.t1 - CALLS.earliest; t <= ball.t1 - CALLS.latest + 1e-6; t += 0.1) {
    const [first, second] = nearest(t);
    if (!first || first.metres > UNDER) continue;
    const mine = shout(script, first.role, { t, call: "mine" });
    if (!second || second.metres > NEARBY) return mine;
    return [...mine, ...shout(script, second.role, { t: t + ANSWERS, call: "yours" })];
  }
  return [];
};

/** The catcher has the whole field in front of them, and says where a slow ball has to go. */
const whereTo = (script: PlayScript): Cue[] => {
  const { event, ball, hit } = script;
  if (event.kind !== "pitch" || !hit?.fielder || !DIRECTED.has(hit.fielder)) return [];
  if (event.contact !== "bunt" && event.contact !== "weak_grounder") return [];
  const contactAt = contactOf(script);
  const picked = ball.find(({ kind, t0 }) => kind === "held" && t0 > contactAt);
  const thrown = ball.find(
    (leg): leg is Flight => leg.kind === "flight" && picked !== undefined && leg.t0 >= picked.t0,
  );
  if (!picked || !thrown) return [];
  const to: GroundPoint = [thrown.to[0], thrown.to[2]];
  const call = distance(to, bagSpot(0)) < AT_BAG ? "one" : distance(to, bagSpot(1)) < AT_BAG ? "two" : null; // prettier-ignore
  return call ? shout(script, "C", { t: Math.max(contactAt + 0.3, picked.t0 - AHEAD), call }) : [];
};

const runnerGoes = (script: PlayScript): Cue[] => {
  const breaks = script.actors.flatMap(({ segments }) =>
    segments.filter(({ motion }) => motion === "runner_break").map(({ t0 }) => t0),
  );
  return breaks.length
    ? shout(script, "SS", { t: Math.min(...breaks) + NOTICED, call: "going" })
    : [];
};

export const fieldCalls = (script: PlayScript): Cue[] => {
  if (script.event.kind === "steal") return runnerGoes(script);
  const contactAt = contactOf(script);
  const hit = script.ball.find(
    (leg): leg is Flight => leg.kind === "flight" && leg.t0 >= contactAt - 0.01,
  );
  return hit ? [...underIt(script, hit), ...whereTo(script)] : [];
};

/** The script with everybody's shouts among its cues. */
export const withFieldCalls = (script: PlayScript): PlayScript => {
  const calls = fieldCalls(script);
  if (!calls.length) return script;
  return { ...script, cues: [...script.cues, ...calls].sort((a, b) => a.t - b.t) };
};
