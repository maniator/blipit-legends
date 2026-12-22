import type { DefensivePosition, GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance } from "@blipit/scene3d/field/geometry";
import { contactOf } from "@blipit/scene3d/timeline/contact";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, BallSegment, Cue, PlayerCall } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";

/**
 * What fielders shout to each other. All of it follows from what everybody can see at that
 * moment, such as somebody standing under the ball or a runner on the move. It never follows from
 * how the play ends, or regular viewers would learn to hear the result.
 */

type Flight = Extract<BallSegment, { kind: "flight" }>;

/** Four men share the field: one for the outfield, one at short, one for the other infielders. */
export type PlayerVoice = "outfield" | "infield" | "short" | "catcher";
const VOICES: Partial<Record<ActorRole, PlayerVoice>> = {
  LF: "outfield",
  CF: "outfield",
  RF: "outfield",
  P: "infield",
  "1B": "infield",
  "2B": "infield",
  "3B": "infield",
  SS: "short",
  C: "catcher",
};
export const voiceOf = (by: ActorRole): PlayerVoice | null => VOICES[by] ?? null;

/** Shorter in the air than this, nobody has time to call for it. */
const HANG = 3;
/** Metres from where it comes down within which a fielder plainly has it. */
const UNDER = { infield: 4, outfield: 2 };
/**
 * Seconds before the ball comes down that a call may start, at the earliest and at the latest. The
 * longest claim takes 1.7 seconds to say, and it has to be over by the catch.
 */
const CALLS = { earliest: 3.2, latest: 1.9 };
/** A teammate this near, in metres, has to hear whose ball it is, and answers this much later. */
const NEARBY = 20;
const ANSWERS = 0.95;
/** Seconds an answer needs before the ball comes down, so that it is over by then. */
const ANSWER_TAKES = 1.2;
const MOUTH = 1.7;
/** Seconds after the first step until somebody has seen the runner go. */
const NOTICED = 0.2;
/** Seconds before the pickup that the catcher calls the base. */
const AHEAD = 0.5;
/** Nobody shouts the same thing every single time. */
const SPEAKS_UP = 0.6;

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
  return spot ? [{ t, kind: "player", call, by, at: [spot[0], MOUTH, spot[1]] }] : [];
};

const speaksUp = ({ event }: PlayScript): boolean =>
  cosmeticFor(`shout:${event.before.gameInstanceId ?? ""}:${event.seq}`).chance(SPEAKS_UP);

/** Whoever is under a high ball claims it, and a teammate close by leaves it to them. */
const underIt = (script: PlayScript, ball: Flight): Cue[] => {
  const by = DEFENSIVE_POSITIONS.find((role) => role === script.hit?.fielder);
  if (!by || ball.t1 - ball.t0 < HANG) return [];
  const down: GroundPoint = [ball.to[0], ball.to[2]];
  const metresAt = (role: DefensivePosition, t: number): number => {
    const spot = placeOf(script, role, t);
    return spot ? distance(spot, down) : Infinity;
  };
  const under = UNDER[voiceOf(by) === "outfield" ? "outfield" : "infield"];
  const earliest = Math.max(ball.t0 + 0.6, ball.t1 - CALLS.earliest);
  for (let t = earliest; t <= ball.t1 - CALLS.latest + 1e-6; t += 0.1) {
    if (metresAt(by, t) > under) continue;
    const mine = shout(script, by, { t, call: "mine" });
    const at = t + ANSWERS;
    // The same voice would seem to answer itself.
    const [other] = DEFENSIVE_POSITIONS.filter((role) => voiceOf(role) !== voiceOf(by))
      .map((role) => ({ role, metres: metresAt(role, t) }))
      .sort((a, b) => a.metres - b.metres);
    const answers = other.metres <= NEARBY && ball.t1 - at >= ANSWER_TAKES;
    return answers ? [...mine, ...shout(script, other.role, { t: at, call: "yours" })] : mine;
  }
  return [];
};

/**
 * On a slow ball to the pitcher or third base with nobody on, the catcher sends the throw to first,
 * whether or not it will be in time. With runners on it could go elsewhere, and naming the base
 * would tell how the play ends.
 */
const whereTo = (script: PlayScript): Cue[] => {
  const { event, ball, hit } = script;
  if (event.kind !== "pitch" || (hit?.fielder !== "P" && hit?.fielder !== "3B")) return [];
  if (event.contact !== "bunt" && event.contact !== "weak_grounder") return [];
  if (event.before.baseLayout.some(Boolean) || !speaksUp(script)) return [];
  const contactAt = contactOf(script);
  const picked = ball.find(({ kind, t0 }) => kind === "held" && t0 > contactAt);
  if (!picked) return [];
  return shout(script, "C", { t: Math.max(contactAt + 0.3, picked.t0 - AHEAD), call: "one" });
};

const runnerGoes = (script: PlayScript): Cue[] => {
  const breaks = script.actors.flatMap(({ segments }) =>
    segments.filter(({ motion }) => motion === "runner_break").map(({ t0 }) => t0),
  );
  if (!breaks.length || !speaksUp(script)) return [];
  return shout(script, "SS", { t: Math.min(...breaks) + NOTICED, call: "going" });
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
