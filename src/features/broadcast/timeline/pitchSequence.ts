import type { Vec3 } from "@feat/broadcast/field/geometry";
import { BALL_RADIUS } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { Assembly } from "./assemble";
import { flight, flightPosition } from "./ballistics";
import type { Cosmetic } from "./cosmetic";
import { toLocal } from "./sampling";
import type { ScriptDraft } from "./scriptDraft";
import { castFor } from "./stage";
import type { UmpireCall } from "./types";

/** Seconds from hand to plate and extra acceleration that bends the path (arm side = +x here). */
const PITCHES: Record<string, { time: number; bend: Vec3 }> = {
  fastball: { time: 0.43, bend: [1.2, 5, 0] },
  slider: { time: 0.48, bend: [-3.5, -0.5, 0] },
  curveball: { time: 0.53, bend: [-2.2, -6, 0] },
  changeup: { time: 0.51, bend: [2.4, 0.5, 0] },
};

/** Depth of the contact plane, just in front of the plate. */
const CONTACT_Z = -0.5;
const MITT_Z = 1.15;
/** Half the thickness of the bat where it meets the ball. */
const BARREL = 0.031;
/** How far round the ball, in radians, the bat meets one that is hit straight up or down. */
const SQUARE_TO = 1.25;

export interface Delivery {
  release: number;
  /** When the ball reaches the contact plane, and where. */
  cross: number;
  crossing: Vec3;
  /** When it reaches the mitt, if nobody hits it. */
  caught: number;
}

const locate = (event: PitchEvent | StealEvent, vary: Cosmetic): Vec3 => {
  const inZone = (): Vec3 => [vary.range(-0.2, 0.2), vary.range(0.55, 1.0), CONTACT_Z];
  if (event.kind === "steal") return [vary.range(-0.3, 0.3), vary.range(0.9, 1.25), CONTACT_Z];
  const missing =
    event.outcome === "ball" || (event.outcome === "swinging_strike" && vary.chance(0.6));
  if (!missing) return inZone();
  const side = vary.chance(0.5) ? 1 : -1;
  return vary.pick<Vec3>([
    [side * vary.range(0.36, 0.62), vary.range(0.5, 1.05), CONTACT_Z],
    [vary.range(-0.25, 0.25), vary.range(0.2, 0.36), CONTACT_Z],
    [vary.range(-0.25, 0.25), vary.range(1.25, 1.5), CONTACT_Z],
  ]);
};

const SIGNING = 3.4;

/** Catcher gets down and gives signs; the pitcher leans in and agrees, or shakes one off. */
const takeSign = (
  draft: ScriptDraft,
  { set, armed, vary }: { set: number; armed: number; vary: Cosmetic },
): void => {
  const pitcher = draft.get("P");
  const motion = vary.chance(0.25) ? "pitch_sign_shake" : "pitch_sign_nod";
  const start = set - pitcher.lasts(motion);
  // Nobody takes a sign with their back to the catcher.
  if (start < Math.max(armed + 0.8, 1.5, pitcher.arrival)) return;
  pitcher.play(motion, start, "pitch_set");
  const catcher = draft.get("C");
  const down = Math.max(0.5, set - SIGNING);
  if (catcher.idleFrom > down) return;
  catcher.loop("catcher_crouch", down);
  catcher.idle("catcher", `signs:${set.toFixed(1)}`, { from: down + 0.2, until: set });
};

const turnedFrom = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Pitcher comes set and throws; catcher, umpire and batter prepare; the ball is on its way. */
export const deliver = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  { assembly, vary }: { assembly: Assembly; vary: Cosmetic },
): Delivery => {
  const pitcher = draft.get("P");
  const catcher = draft.get("C");
  const runnersOn = event.before.baseLayout.some(Boolean);
  const motion = runnersOn ? "pitch_stretch" : "pitch_windup";
  const lead = getMotionInfo(motion).markers.release ?? 1.2;
  const release = assembly.ready + vary.range(0.5, 1.1) + lead;

  // Whoever turned to take a throw, back up a base or chat has to square up again.
  const set = Math.max(0, release - lead - 0.9);
  const square = Math.max(0, set - 0.8);
  for (const { role, yaw } of castFor(event.before)) {
    const actor = draft.actors.get(role);
    if (!actor || role === "on_deck") continue;
    // The pitcher turns round as soon as the ball is back, to have time for the sign.
    const t = Math.max(
      role === "P" ? Math.min(square, actor.idleFrom + 0.3) : square,
      actor.arrival,
    );
    const latest = role === "P" ? set : release;
    if (turnedFrom(actor.where(t).yaw, yaw) > 0.12) actor.face(t, yaw, Math.max(0.2, latest - t));
  }
  takeSign(draft, { set, armed: assembly.armed, vary });
  pitcher.loop("pitch_set", set);
  pitcher.sync({ motion, marker: "release", at: release, then: "field_ready" });
  catcher.loop("catcher_crouch", Math.max(0, Math.min(assembly.ready - 0.9, set - 1.8)));
  draft.get("ump_plate").loop("umpire_ready", Math.max(0, assembly.ready - 0.5));
  for (const role of ["1B", "2B", "3B", "SS", "LF", "CF", "RF"] as const)
    draft.get(role).loop("field_ready", Math.max(0, release - vary.range(1, 1.5)));
  draft.get("batter").loop("bat_stance", Math.max(0, assembly.ready - 0.6));
  for (const role of ["runner_1", "runner_2", "runner_3"] as const)
    draft.actors.get(role)?.loop("runner_lead", Math.max(0, assembly.ready - 0.3));

  const kind = (event.kind === "pitch" && event.pitchType) || "fastball";
  const pitch = PITCHES[kind] ?? PITCHES.fastball;
  const from = pitcher.hand("throwing", release);
  const crossing = locate(event, vary);
  const arm = pitcher.track.throws === "R" ? -1 : 1;
  const bend: Vec3 = [pitch.bend[0] * arm, pitch.bend[1], pitch.bend[2]];
  const time = pitch.time * vary.range(0.97, 1.03);
  const toMitt = (MITT_Z - from[2]) / (CONTACT_Z - from[2]);
  const caught = release + time * toMitt;
  const mitt: Vec3 = [
    crossing[0] * 1.06,
    Math.max(0.16, crossing[1] - 0.22 * (toMitt - 1) * 10 * 0.35),
    MITT_Z,
  ];

  draft.hold(Math.max(0, release - lead - 0.9), "P", "throwing");
  const pitched = flight(release, caught, from, mitt, bend);
  draft.fly(pitched);
  draft.shot({ t: 0, kind: "pitcher_close", subject: "P" });
  const cross = release + time;
  return { release, cross, crossing: flightPosition(pitched, cross), caught };
};

/** The pitch pops the mitt. */
export const receivePitch = (draft: ScriptDraft, { caught }: Delivery): void => {
  const flightSegment = draft.ball[draft.ball.length - 1];
  const mitt = flightSegment.kind === "flight" ? flightSegment.to : ([0, 0.7, MITT_Z] as const);
  const catcher = draft.get("C");
  const { root } = catcher.frame(caught);
  catcher.sync({
    motion: "catcher_receive",
    marker: "catch",
    at: caught,
    then: "catcher_crouch",
    target: toLocal(root, catcher.scale, mitt),
  });
  catcher.reach("glove", caught, mitt, 0.22);
  draft.hold(caught, "C", "glove");
  draft.sound(caught, "glove_pop", mitt, 0.9);
};

export const swingAt = (
  draft: ScriptDraft,
  { cross, crossing }: Delivery,
  options: { motion?: "bat_swing" | "bat_bunt"; miss?: number; loft?: number } = {},
): number => {
  const batter = draft.get("batter");
  const { root } = batter.frame(cross);
  const { motion = "bat_swing", miss = 0, loft = 0 } = options;
  // Their surfaces meet, not their middles: under a fly ball, behind a liner, over a grounder.
  const under = loft * SQUARE_TO;
  const apart = BARREL + BALL_RADIUS;
  const point: Vec3 = [
    crossing[0],
    crossing[1] + miss - Math.sin(under) * apart,
    crossing[2] + Math.cos(under) * apart,
  ];
  return batter.sync({
    motion,
    marker: "contact",
    at: cross,
    then: "stand",
    target: toLocal(root, batter.scale, point),
  });
};

const CALL_MOTION = {
  strike: "umpire_strike",
  strikeout: "umpire_strikeout",
  out: "umpire_out",
  safe: "umpire_safe",
} as const;

/** Voice and signal together. */
export const callIt = (
  draft: ScriptDraft,
  umpire: "ump_plate" | "ump_first" | "ump_third",
  t: number,
  call: UmpireCall,
): void => {
  draft.cue({ t, kind: "umpire", call });
  const motion = CALL_MOTION[call as keyof typeof CALL_MOTION];
  if (motion) draft.get(umpire).sync({ motion, marker: "call", at: t });
};

/** Catcher stands and lobs it back. */
export const returnToPitcher = (draft: ScriptDraft, release: number): number => {
  const arrive = release + 1;
  draft.get("P").loop("stand", Math.max(0, release - 1));
  draft.throwTo({
    from: "C",
    to: "P",
    release,
    arrive,
    throwMotion: "field_toss",
    catchMotion: "field_catch_chest",
  });
  return arrive;
};
