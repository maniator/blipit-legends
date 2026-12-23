import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { pitchPoint } from "@blipit/scene3d/field/strikeZone";
import { batSweetSpot, getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import {
  flight,
  flightPosition,
  flightReaches,
  flightThrough,
} from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import { toLocal } from "@blipit/scene3d/timeline/sampling";
import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import type { PitchEvent, RecordedPitch, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "./actorDraft";
import type { Assembly } from "./assemble";
import { giveSigns, ROW } from "./catcherSigns";
import {
  DAYLIGHT,
  LOWEST_BAT,
  meetsAfter,
  pulled,
  recordedPitchOf,
  underneath,
  wasHit,
} from "./recordedPitch";
import type { ScriptDraft } from "./scriptDraft";
import { castFor } from "./stage";

/** Seconds from hand to plate and extra acceleration that bends the path (arm side = +x here). */
const PITCHES: Record<string, { time: number; bend: Vec3 }> = {
  fastball: { time: 0.43, bend: [1.2, 5, 0] },
  slider: { time: 0.48, bend: [-3.5, -0.5, 0] },
  curveball: { time: 0.5, bend: [-2.2, -3, 0] },
  changeup: { time: 0.51, bend: [2.4, 0.5, 0] },
};

/** Depth of the contact plane, just in front of the plate. */
const CONTACT_Z = -0.5;
const MITT_Z = 1.15;
/** Half the thickness of the bat where it meets the ball. */
const BARREL = 0.031;
/** How far round the ball, in radians, the bat meets one that is hit straight up or down. */
const SQUARE_TO = 1.25;
/** Middle of a mitt that rests on the ground. */
const LOWEST_MITT = 0.16;
/** Seconds from the dirt to the mitt; less than this and it is caught before it lands. */
const SHORTEST_HOP = 0.02;
/** Metres between a bunter's bat and a ball that gets by it. */
const BUNT_MISS = 0.11;

export interface Delivery {
  release: number;
  /** When the ball reaches the contact plane, and where; a ball that is hit, when it meets the bat. */
  cross: number;
  crossing: Vec3;
  /** When it reaches the mitt, if nobody hits it. */
  caught: number;
  /** Where the ball is, until then. */
  ballAt: (t: number) => Vec3;
}

/** Made up, for a pitch whose real location is not known. */
const invent = (event: PitchEvent | StealEvent, vary: Cosmetic): Vec3 => {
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

const locate = (
  event: PitchEvent | StealEvent,
  { batterScale, vary }: { batterScale: number; vary: Cosmetic },
): Vec3 => {
  // Drawn either way, so that a known location changes nothing else about the play.
  const invented = invent(event, vary);
  return event.kind === "pitch" && event.location
    ? pitchPoint(event.location, batterScale, CONTACT_Z)
    : invented;
};

interface TakesSign {
  set: number;
  armed: number;
  vary: Cosmetic;
  event: PitchEvent | StealEvent;
  /** The pitch that is coming. */
  pitch: PitchType;
}

/**
 * Catcher gets down and gives signs; the pitcher leans in and agrees, or shakes one off. Tells
 * whether the catcher is taken care of until the pitcher comes set.
 */
const takeSign = (draft: ScriptDraft, { set, armed, vary, ...coming }: TakesSign): boolean => {
  const pitcher = draft.get("P");
  // Nobody takes a sign with their back to the catcher.
  const earliest = Math.max(armed + 0.8, 1.5, pitcher.arrival);
  const fits = (sign: MotionName) => set - pitcher.lasts(sign) >= earliest;
  const { event, pitch } = coming;
  const watched = Boolean(event.before.baseLayout[1]);
  // Shaking one off takes longer; without the time for it they agree at once. With somebody on
  // second it would show him which sign counts.
  const shakes = vary.chance(0.25) && !watched && fits("pitch_sign_shake");
  const motion = shakes ? "pitch_sign_shake" : "pitch_sign_nod";
  if (!fits(motion)) return false;
  const own = cosmeticFor(`signs:${event.before.gameInstanceId ?? ""}:${event.seq}`);
  // He hides the real sign in a row then, and gives none without the time for it.
  const free = Math.max(earliest, draft.get("C").idleFrom + 0.7);
  const spare = set - pitcher.lasts(motion) - free;
  const most = Math.floor(spare / ROW.quick) + 1;
  const row = !watched ? 1 : most < ROW.least ? 0 : Math.min(own.pick([3, 4, 4]), most);
  const every = row > 1 ? Math.min(ROW.slow, spare / (row - 1)) : ROW.slow;
  const reads = Math.max(0, row - 1) * every;
  const start = set - pitcher.lasts(motion) - reads;
  pitcher.play(motion, start, "pitch_set", { reads });
  return giveSigns(draft, { pitch, row, every, reads, answer: motion, start, set, vary: own });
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
  const recorded = recordedPitchOf(event);
  const kind = recorded?.flight.kind ?? ((event.kind === "pitch" && event.pitchType) || "fastball");
  const signing = takeSign(draft, { set, armed: assembly.armed, vary, event, pitch: kind });
  pitcher.loop("pitch_set", set);
  pitcher.sync({ motion, marker: "release", at: release, then: "field_ready" });
  // Only once back from a throw to the mound: the way back takes steps.
  const down = Math.max(0, Math.min(assembly.ready - 0.9, set - 1.8), catcher.arrival);
  // Signs are given to the end: cut off, the hand would shoot back through the thigh.
  if (!signing) catcher.loop("catcher_crouch", Math.min(down, release - 0.8));
  draft.get("ump_plate").loop("umpire_ready", Math.max(0, assembly.ready - 0.5));
  for (const role of ["1B", "2B", "3B", "SS", "LF", "CF", "RF"] as const)
    draft.get(role).loop("field_ready", Math.max(0, release - vary.range(1, 1.5)));
  draft.get("batter").loop("bat_stance", Math.max(0, assembly.ready - 0.6));
  for (const role of ["runner_1", "runner_2", "runner_3"] as const)
    draft.actors.get(role)?.loop("runner_lead", Math.max(0, assembly.ready - 0.3));

  const pitch = PITCHES[kind] ?? PITCHES.fastball;
  const from = pitcher.hand("throwing", release);
  const crossing = locate(event, { batterScale: draft.get("batter").scale, vary });
  const arm = pitcher.track.throws === "R" ? -1 : 1;
  const bend: Vec3 = [pitch.bend[0] * arm, pitch.bend[1], pitch.bend[2]];
  // Drawn either way, so that a known speed changes nothing else about the play.
  const invented = pitch.time * vary.range(0.97, 1.03);
  const time = recorded?.flight.arrives ?? invented;
  const cross = release + time;
  const caught = release + time * ((MITT_Z - from[2]) / (CONTACT_Z - from[2]));
  const through = { t: cross, at: crossing };
  const end = flightThrough({ t0: release, t1: caught, from, through, spin: bend });
  const path = flight(release, caught, from, end, bend);
  const low = flightReaches(path, LOWEST_MITT);

  draft.passToHand("P", release, { earliest: release - lead });
  let ballAt = (t: number): Vec3 => flightPosition(path, t);
  if (low === null) draft.fly(path);
  else {
    // Off the dirt into the mitt; one that would only just land is scooped before it does.
    const lands = flightReaches(path, BALL_RADIUS);
    const turns = Math.max(cross, lands !== null && lands < caught - SHORTEST_HOP ? lands : low);
    const at = flightPosition(path, turns);
    const mitt: Vec3 = [end[0], LOWEST_MITT, MITT_Z];
    const hop = flight(turns, caught, at, mitt);
    draft.fly(flight(release, turns, from, at, bend), hop);
    ballAt = (t) => flightPosition(t < turns ? path : hop, t);
  }
  draft.shot({ t: 0, kind: "pitcher_close", subject: "P" });
  if (!recorded || !wasHit(recorded)) return { release, cross, crossing, caught, ballAt };
  const met = cross + meetsAfter(recorded);
  return { release, cross: met, crossing: ballAt(met), caught, ballAt };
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

/** Plays the swing or the bunt so that the bat is at `point` at `at`. Returns when it ends. */
const bringBat = (
  draft: ScriptDraft,
  { motion, at, point }: { motion: "bat_swing" | "bat_bunt"; at: number; point: Vec3 },
): number => {
  const batter = draft.get("batter");
  const { root } = batter.frame(at);
  const target = toLocal(root, batter.scale, point);
  return batter.sync({ motion, marker: "contact", at, then: "stand", target });
};

export const swingAt = (
  draft: ScriptDraft,
  { cross, crossing }: Pick<Delivery, "cross" | "crossing">,
  options: { motion?: "bat_swing" | "bat_bunt"; miss?: number; loft?: number } = {},
): number => {
  const { motion = "bat_swing", miss = 0, loft = 0 } = options;
  // Their surfaces meet, not their middles: under a fly ball, behind a liner, over a grounder.
  const under = loft * SQUARE_TO;
  const apart = BARREL + BALL_RADIUS;
  const point: Vec3 = [
    crossing[0],
    crossing[1] + miss - Math.sin(under) * apart,
    crossing[2] + Math.cos(under) * apart,
  ];
  return bringBat(draft, { motion, at: cross, point });
};

/** Metres from the sweet spot to the handle and to the end of the barrel, as far as a ball could touch. */
const BAT = { handle: -0.45, end: 0.15 };
/** Seconds before and after the ball gets to the plate to look at, then closer around the nearest. */
const LOOKS = { before: 0.05, after: 0.035, every: 0.004, closer: 0.0005 };

/** Metres from the middle of the ball to the middle of the bat when they are closest. */
const closestCall = (
  batter: ActorDraft,
  { passes, ballAt }: { passes: number; ballAt: (t: number) => Vec3 },
): number => {
  const gapAt = (t: number): number => {
    const { pose, root } = batter.frame(t);
    const { batDir } = pose;
    const middle = batSweetSpot(pose, batter.side);
    if (!middle || !batDir) return Infinity;
    const away = toLocal(root, batter.scale, ballAt(t)).map((v, i) => v - middle[i]);
    const along = batDir.reduce((sum, v, i) => sum + v * away[i], 0);
    const nearest = Math.max(BAT.handle, Math.min(BAT.end, along));
    return Math.hypot(...away.map((v, i) => v - batDir[i] * nearest)) * batter.scale;
  };
  let closest = { t: passes, gap: Infinity };
  const look = (from: number, to: number, every: number): void => {
    for (let t = from; t <= to; t += every) {
      const gap = gapAt(t);
      if (gap < closest.gap) closest = { t, gap };
    }
  };
  look(passes - LOOKS.before, passes + LOOKS.after, LOOKS.every);
  look(closest.t - LOOKS.every, closest.t + LOOKS.every, LOOKS.closer);
  return closest.gap;
};

/** A swing that comes up empty: where it was aimed, or as far over or under as it takes to miss. */
const missWith = (
  draft: ScriptDraft,
  {
    at,
    aimed,
    passes,
    ballAt,
  }: { at: number; aimed: Vec3; passes: number; ballAt: (t: number) => Vec3 },
): number => {
  let up = aimed[1] < ballAt(passes)[1] ? -1 : 1;
  let height = aimed[1];
  let end = 0;
  for (let tries = 0; tries < 8; tries++) {
    end = bringBat(draft, { motion: "bat_swing", at, point: [aimed[0], height, aimed[2]] });
    const gap = closestCall(draft.get("batter"), { passes, ballAt });
    if (gap >= DAYLIGHT) break;
    height += up * (DAYLIGHT - gap + 0.02);
    if (up < 0 && height < LOWEST_BAT) {
      // No room under a ball in the dirt.
      up = 1;
      height = ballAt(passes)[1] + DAYLIGHT;
    }
  }
  return end;
};

/** The swing the engine recorded: a hit where it met the ball, a miss where and when it went by. */
export const swingAsRecorded = (
  draft: ScriptDraft,
  delivery: Delivery,
  recorded: RecordedPitch,
): number => {
  const { swing, flight: thrown } = recorded;
  const batter = draft.get("batter");
  const hands = Math.sign(batter.where(delivery.cross).at[0]);
  const motion = swing.swing === "bunt" ? "bat_bunt" : "bat_swing";
  if (wasHit(recorded)) {
    const end = swingAt(draft, delivery, { motion, loft: underneath(recorded) });
    const aim = { pull: pulled(recorded, hands), loft: underneath(recorded) };
    batter.aimSwing(delivery.cross, aim);
    return end;
  }
  const { cross, crossing, release, ballAt } = delivery;
  if (swing.swing !== true) {
    // A bunt says only that it missed: the ball goes by just under or over the bat.
    const over = thrown.spot.y < 0 ? BUNT_MISS : -BUNT_MISS;
    return bringBat(draft, {
      motion,
      at: cross,
      point: [crossing[0], crossing[1] + over, crossing[2]],
    });
  }
  const aimed = pitchPoint(swing.aim, batter.scale, CONTACT_Z);
  return missWith(draft, { at: release + swing.at, aimed, passes: cross, ballAt });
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
