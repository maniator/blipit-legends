import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS, batterSpot, distance } from "@blipit/scene3d/field/geometry";
import { flight, hops } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import { headIn, PAST_HOME, settleOnBag } from "./baserunning";
import { callIt } from "./calls";
import { chaseFoul } from "./chase";
import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import type { FoulPlan } from "./foulBall";
import { followFoul, foulLaunch, planFoul } from "./foulBall";
import { intoTheSeats } from "./intoTheSeats";
import type { Delivery } from "./pitchSequence";
import { receivePitch, swingAsRecorded, swingAt } from "./pitchSequence";
import { nearestPart } from "./plunk";
import { recordedPitchOf } from "./recordedPitch";
import type { ScriptDraft } from "./scriptDraft";

/** Metres a second to first on a walk: an easy jog, or a run when the viewer is in a hurry. */
const STROLL = 3.4;
const HUSTLE = 6.6;

/** Everyone who moves up on a walk goes to the next base, with the camera on the hitter. */
export const awardFirst = (
  draft: ScriptDraft,
  event: PitchEvent,
  { t, hurried }: { t: number; hurried: boolean },
): number => {
  const speed = hurried ? HUSTLE : STROLL;
  const batter = draft.get("batter");
  const lead = event.moves.find((move) => move.to === "home" && move.from !== "batter");
  if (hurried) draft.shot({ t: t + 0.3, kind: "runner", subject: "batter" });
  else {
    draft.shot({ t: t + 0.3, kind: "player_close", subject: "batter" });
    draft.shot({ t: t + 3.4, kind: "runner", subject: lead ? "runner_3" : "batter" });
  }
  batter.track.equipment.batUntil = t + 0.5;
  draft.sound(t + 0.8, "bat_drop", [0.8, 0, 0.3], 0.3);
  let last = t;
  for (const move of event.moves) {
    if (move.to === "out" || move.to === move.from) continue;
    const role =
      move.from === "batter" ? "batter" : (`runner_${(move.from + 1) as 1 | 2 | 3}` as const);
    const bag: Bag = move.to === "home" ? 3 : move.to;
    const actor = draft.get(role);
    const start = t + (role === "batter" ? 0.6 : 0.3);
    // Over the plate and on, not to a halt on it.
    const via = bag === 3 ? [bagSpot(bag), PAST_HOME[0]] : [bagSpot(bag)];
    const metres = via.reduce(
      (sum, to, i) => sum + distance(i ? via[i - 1] : actor.where(start).at, to),
      0,
    );
    const arrive = start + metres / speed;
    if (role === "batter" && !hurried) actor.go({ t0: start, t1: arrive, via, gait: "jog" });
    else actor.go({ t0: start, t1: arrive, via, carry: bag === 3 });
    if (bag === 3) headIn(draft, role, { t: arrive, team: event.battingTeam });
    else settleOnBag(draft, role, bag, arrive);
    // The picture stays on a run until it is in.
    if (bag === 3 && !hurried) draft.shot({ t: arrive + 0.6, kind: "runner", subject: "batter" });
    last = Math.max(last, arrive);
  }
  return last;
};

/** Between pitches a hitter lets go: out of the box, or a breath and a look round inside it. */
const unwind = (
  draft: ScriptDraft,
  t: number,
  { swung, vary }: { swung: boolean; vary: Cosmetic },
): number => {
  const batter = draft.get("batter");
  if (swung) return batter.play("bat_leave", Math.max(t, batter.idleFrom + 0.15), "bat_rest");
  return vary.chance(0.5)
    ? batter.play("bat_step_out", t, "bat_rest")
    : batter.play("bat_relax", t, "bat_stance");
};

/** Seconds before and after a pitch crosses the plate in which it can get a hitter. */
const GETS_HIM = 0.02;
/** Metres up, on someone of average height, from which a pitch gets the arm or ribs, not the leg. */
const BELT = 0.95;

/** Off a body a ball has lost nearly all of its speed: it pops up a little, drops and rolls dead. */
const dropsOff = (
  draft: ScriptDraft,
  { t, from, side }: { t: number; from: Vec3; side: number },
) => {
  const rise = 0.9;
  const fall = (rise + Math.sqrt(rise * rise + 2 * 9.81 * (from[1] - BALL_RADIUS))) / 9.81;
  const lands = t + fall;
  const [x, , z] = from;
  const down: Vec3 = [x - side * 0.3, BALL_RADIUS, z - 0.7];
  const rest: Vec3 = [x - side * 0.62, BALL_RADIUS, z - 1.45];
  const still = lands + 0.75;
  draft.fly(flight(t, lands, from, down), ...hops(lands, still, down, rest, 3));
  draft.dead(still, rest);
};

/**
 * The pitch gets the hitter: off the body and into the dirt, and first base is theirs. The engine
 * knows only that it was too far inside, so the picture lets it end on the nearest arm, leg or side.
 */
const hitByPitch = (
  draft: ScriptDraft,
  event: PitchEvent,
  { delivery, hurried }: { delivery: Delivery; hurried: boolean },
): number => {
  const { release, cross, ballAt } = delivery;
  const batter = draft.get("batter");
  const high = ballAt(cross)[1] > BELT * batter.scale;
  const out = batter.sync({
    motion: high ? "bat_plunked_high" : "bat_plunked_low",
    marker: "contact",
    at: cross,
    then: "bat_rest",
  });
  const { t, at: body } = nearestPart(batter, ballAt, {
    from: cross - GETS_HIM,
    to: cross + GETS_HIM,
  });
  const pitch = draft.ball.find((s) => s.kind === "flight" && Math.abs(s.t0 - release) < 1e-6);
  if (pitch?.kind === "flight") draft.fly({ ...pitch, t1: t, to: body });
  const side = Math.sign(batter.where(cross).at[0]);
  dropsOff(draft, { t, from: body, side });
  draft.sound(t, "glove_catch", body, 0.6);
  // Both arms go up: the ball is dead. Nobody calls the pitch.
  callIt(draft, "ump_plate", { t: t + 0.6, call: "foul", silent: true });
  draft.revealAt = t + 0.6;
  draft.highlight = [Math.max(0, release - 1.5), t + 2.4];
  // From the back of the center field camera to the whole hitter, to see where it hurts.
  if (!hurried)
    draft.shot({ t: t + 0.95, kind: high ? "player_close" : "runner", subject: "batter" });
  // Nothing to catch: the catcher gets up to look after them.
  draft.get("C").play("catcher_rise", t + 0.45);
  return awardFirst(draft, event, { t: hurried ? t + 1.2 : out, hurried });
};

/** A pitch nobody puts in play. Returns when the action is over. */
export const playTaken = (
  draft: ScriptDraft,
  event: PitchEvent,
  { delivery, vary, hurried }: { delivery: Delivery; vary: Cosmetic; hurried: boolean },
): number => {
  const { outcome, result } = event;
  const batter = draft.get("batter");
  const recorded = recordedPitchOf(event);
  if (recorded?.call === "hitBatter") return hitByPitch(draft, event, { delivery, hurried });
  receivePitch(draft, delivery);
  if (outcome === "swinging_strike") {
    const miss = vary.pick([-1, 1]) * vary.range(0.1, 0.2);
    const end = recorded
      ? swingAsRecorded(draft, delivery, recorded)
      : swingAt(draft, delivery, { miss });
    batter.play("bat_recover", end);
  } else
    batter.sync({ motion: "bat_take", marker: "contact", at: delivery.cross, then: "bat_stance" });

  const calledAt = delivery.caught + (outcome === "swinging_strike" ? 0.35 : 0.5);
  draft.revealAt = calledAt;
  const swung = outcome === "swinging_strike";
  draft.highlight = [Math.max(0, delivery.release - 1.5), calledAt + 1];
  if (result === "strikeout") {
    callIt(draft, "ump_plate", { t: calledAt, call: "strikeout" });
    // First the swing has to come round, or the hitter to step out of the box.
    const from = swung
      ? Math.max(calledAt + 0.5, batter.idleFrom)
      : hurried
        ? calledAt + 0.5
        : batter.play("bat_step_out", calledAt + 0.3, "bat_rest");
    const end = batter.play("dejected", from, "stand", { longest: 3.2 });
    headIn(draft, "batter", { t: end - 0.6, team: event.battingTeam });
    if (event.endsHalf || vary.chance(0.25))
      draft.get("P").play("celebrate", calledAt + 0.6, "stand", { longest: 2.4 });
    if (hurried) return calledAt + 2;
    // Stay with the hitter for the walk back, then the next one comes up.
    // Head down first; the face shows once they look up and leave.
    draft.shot({ t: calledAt + 0.9, kind: "player_close", subject: "batter" });
    draft.shot({ t: end + 0.2, kind: "face_close", subject: "batter" });
    return end + 2.6;
  }
  if (result === "walk") {
    callIt(draft, "ump_plate", { t: calledAt, call: "ball" });
    return awardFirst(draft, event, { t: calledAt + 0.5, hurried });
  }
  callIt(draft, "ump_plate", { t: calledAt, call: outcome === "ball" ? "ball" : "strike" });
  const over = calledAt + 0.8;
  if (hurried) return over;
  // The ball goes back to the pitcher meanwhile.
  return Math.max(over, unwind(draft, calledAt + 0.1, { swung, vary }) - 1.3);
};

/** Made up, for a foul nobody recorded. `late` is the side a late swing sends it to. */
const inventFoul = (late: 1 | -1, vary: Cosmetic): FoulPlan => {
  const kind = vary.pick(["back", "back", "stands", "chopper"] as const);
  const hang = { back: 1.1, stands: vary.range(2.6, 3.8), chopper: 1.6 }[kind];
  const to = {
    back: [vary.range(-6, 6), vary.range(5, 9), 17] as const,
    stands: intoTheSeats([late * vary.range(38, 52), vary.range(5, 10), vary.range(-24, -4)]),
    chopper: [late * vary.range(14, 24), 0.04, vary.range(-10, 2)] as const,
  }[kind];
  return { kind, hang, to };
};

/** Seconds from the start of the signal for a foul until its arms are up. */
const ARMS_UP = 0.5;

/** Contact, but out of play. */
export const playFoul = (
  draft: ScriptDraft,
  event: PitchEvent,
  { delivery, vary, hurried }: { delivery: Delivery; vary: Cosmetic; hurried: boolean },
): number => {
  const { cross, crossing } = delivery;
  const batter = draft.get("batter");
  const bats = batterSpot("R")[0] * batter.where(cross).at[0] > 0 ? "R" : "L";
  const recorded = recordedPitchOf(event);
  const { kind, hang, to, rolls, flies } = recorded
    ? recorded.path
      ? followFoul(recorded.path, { t0: cross, from: crossing })
      : planFoul(foulLaunch(recorded, bats))
    : inventFoul(bats === "R" ? 1 : -1, vary);
  const swung = recorded
    ? swingAsRecorded(draft, delivery, recorded)
    : swingAt(draft, delivery, { loft: kind === "chopper" ? -1 : 1 });
  batter.play("bat_recover", swung);
  draft.fly(...(flies ?? [flight(cross, cross + hang, crossing, to)]));
  if (recorded?.track) chaseFoul(draft, { track: recorded.track, contactAt: cross });
  if (flies) draft.dead(flies[flies.length - 1].t1, to);
  else if (rolls) {
    const stops = cross + hang + rolls.seconds;
    draft.fly(...hops(cross + hang, stops, to, rolls.to, 4));
    draft.dead(stops, rolls.to);
  } else draft.dead(cross + hang, to);
  draft.sound(cross, "bat_foul", crossing, 0.9);
  if (kind === "back" && !rolls) draft.sound(cross + hang, "backstop", to, 0.5);
  // Both arms go up on every foul. The picture stays home for one that goes straight back.
  if (kind === "back") draft.shot({ t: cross + 0.4, kind: "batter_close", subject: "ump_plate" });
  // One that the engine follows might still be caught: nobody says anything until it is down.
  const known = recorded ? cross + Math.max(hang, rolls ? 0.7 : 0) : cross + Math.min(1.2, hang);
  const calledAt = recorded ? Math.max(cross + 0.75, known + ARMS_UP) : cross + 0.75;
  callIt(draft, "ump_plate", { t: calledAt, call: "foul", silent: kind !== "back" });
  draft.revealAt = known;
  draft.highlight = [Math.max(0, delivery.release - 1), Math.max(cross + 1.5, known + 0.3)];
  // Nobody follows the camera back from the seats: cut home to whoever is getting ready again.
  // Unless the fans are worth watching: now and then see who comes up with it.
  const linger = kind === "stands" && !hurried && vary.chance(0.5) ? 3 : 0.5;
  // Long enough to see a ball on the ground get away.
  const still = cross + hang + Math.min(1.4, rolls?.seconds ?? 0);
  const back = still + (kind === "back" ? 0.9 : linger);
  // The umpire hands out a fresh ball, but not while the camera is still on the old one.
  draft.hold(kind === "back" ? still + 0.6 : back + 0.1, "C", "throwing");
  draft.shot({
    t: back,
    ...vary.pick([
      { kind: "batter_close", subject: "batter" },
      { kind: "pitcher_close", subject: "P" },
      { kind: "player_close", subject: "batter" },
    ] as const),
  });
  const over = Math.max(back + (hurried ? 0 : 1.8), draft.revealAt + 0.6);
  return hurried ? over : Math.max(over, unwind(draft, cross + 1, { swung: true, vary }));
};
