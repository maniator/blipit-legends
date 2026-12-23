import type { GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS, batterSpot, distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { bounces, flight, lofted } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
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
import type { PlunkedPart } from "./plunk";
import { nearestPart } from "./plunk";
import { GOES_DOWN, reactionTo } from "./plunkReaction";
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

/**
 * Off flesh a ball has lost nearly all of its speed: it pops up a little and drops beside them,
 * toward the plate and the catcher. Off the bones of an arm or a shin it comes back out in front,
 * between their way to first and the way home from third.
 */
const dropsOff = (
  draft: ScriptDraft,
  { t, from, part, vary }: { t: number; from: Vec3; part: PlunkedPart; vary: Cosmetic },
) => {
  const bone = part === "arm" || part === "shin";
  const rise = part === "arm" ? vary.range(1, 2) : vary.range(0.4, 1);
  const fall = (rise + Math.sqrt(rise * rise + 2 * 9.81 * (from[1] - BALL_RADIUS))) / 9.81;
  const lands = t + fall;
  const [x, , z] = from;
  // Metres it flies, then rolls; which way that is; and how far aside for each metre of it.
  const [out, on] = bone ? [vary.range(1.4, 2.8), vary.range(0.8, 1.8)] : [0.2, 0.3];
  const toward = bone ? -1 : 1;
  const aside = bone ? vary.range(-0.25, 0.05) : -Math.sign(x) * vary.range(0.4, 1);
  const after = (metres: number): Vec3 => {
    const along = metres / Math.hypot(1, aside);
    return [x + along * aside, BALL_RADIUS, z + along * toward];
  };
  const [down, rest] = [after(out), after(out + on)];
  const still = lands + (bone ? 1.1 : 0.75);
  const drop = flight(t, lands, from, down);
  draft.fly(drop, ...bounces(drop, still, rest));
  draft.dead(still, rest);
};

/** Metres a second from which the crowd holds its breath, and home fans boo. */
const NASTY = 40;

/** The stands hold their breath, and the home fans let the visitors' pitcher hear it. */
const standsSee = (
  draft: ScriptDraft,
  { battingTeam, endsGame }: PitchEvent,
  { t, speed }: { t: number; speed: number },
): void => {
  const nasty = speed >= NASTY;
  const intensity = nasty ? 0.8 : 0.5;
  draft.cue({ t: t + 0.15, kind: "crowd", reaction: "gasp", intensity, favors: battingTeam });
  // A boo comes from whoever it goes against.
  if (battingTeam === 1 && nasty && !endsGame)
    draft.cue({ t: t + 1.6, kind: "crowd", reaction: "boo", intensity: 0.5, favors: 0 });
};

/** Seconds after the blow that a pitcher needs to see what he has done. */
const SEES_IT = 0.5;
/** Metres the catcher comes over to somebody who is down. */
const COMES_OVER = 0.7;

/** The pitcher looks away, and the catcher looks after whoever is down. */
const playersSee = (
  draft: ScriptDraft,
  { t, down, vary }: { t: number; down: boolean; vary: Cosmetic },
): void => {
  const pitcher = draft.get("P");
  const looksAway = Math.max(t + SEES_IT, pitcher.idleFrom);
  if (vary.chance(0.6)) pitcher.play("dejected", looksAway, "stand", 2.6);
  else pitcher.play("habit_cap", looksAway, "stand");

  const catcher = draft.get("C");
  // Nothing to catch: up at once.
  const up = catcher.play("catcher_rise", t + 0.45);
  const { at } = catcher.where(up);
  const him = draft.get("batter").where(up).at;
  const yaw = yawToward(at, him);
  const k = down ? COMES_OVER / distance(at, him) : 0.1;
  const to: GroundPoint = [at[0] + (him[0] - at[0]) * k, at[1] + (him[1] - at[1]) * k];
  catcher.go({ t0: up, t1: up + (down ? 1.1 : 0.5), via: [to], yaw });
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
  // Its own source of chance: nothing else about the play changes with it.
  const vary = cosmeticFor(`plunk:${event.before.gameInstanceId ?? ""}:${event.seq}`);
  const takes = (motion: MotionName) =>
    batter.sync({ motion, marker: "contact", at: cross, then: "bat_rest" });
  const gets = () => nearestPart(batter, ballAt, { from: cross - GETS_HIM, to: cross + GETS_HIM });
  // They all turn away from it alike, and that decides where it gets them.
  const {
    t,
    at: body,
    part,
    back,
  } = batter.rehearse(() => {
    takes("bat_plunked_high");
    return gets();
  });
  const speed = Math.hypot(...ballAt(cross).map((v, i) => v - ballAt(cross - 0.02)[i])) / 0.02;
  // At high speed there is no time to get up again, and nobody lies there who has just won the game.
  const upright = hurried || event.endsGame;
  const { playerId: batterId } = batter.track;
  const reaction = reactionTo(event, { part, back, speed, batterId, upright });
  const out = takes(reaction);
  const pitch = draft.ball.find((s) => s.kind === "flight" && Math.abs(s.t0 - release) < 1e-6);
  if (pitch?.kind === "flight") draft.fly({ ...pitch, t1: t, to: body });
  dropsOff(draft, { t, from: body, part, vary });
  draft.sound(t, "glove_catch", body, 0.6);
  // Both arms go up: the ball is dead. Nobody calls the pitch.
  callIt(draft, "ump_plate", { t: t + 0.6, call: "foul", silent: true });
  draft.revealAt = t + 0.6;
  const down = GOES_DOWN.has(reaction);
  draft.highlight = [Math.max(0, release - 1.5), down ? out : t + 2.4];
  standsSee(draft, event, { t, speed });
  if (hurried) {
    draft.get("C").play("catcher_rise", t + 0.45);
    return awardFirst(draft, event, { t: t + 1.2, hurried });
  }
  playersSee(draft, { t, down, vary });
  // From the back of the center field camera to the whole hitter, to see where it hurts.
  const legs = part === "thigh" || part === "shin";
  draft.shot({ t: t + 0.95, kind: legs ? "runner" : "player_close", subject: "batter" });
  // What he is looking at.
  if (reaction === "bat_plunked_stare")
    draft.shot({ t: t + 2.6, kind: "pitcher_close", subject: "P" });
  // Glad to see them up again.
  if (down)
    draft.cue({
      ...{ t: out + 0.4, kind: "crowd", reaction: "applause", intensity: 0.45 },
      favors: event.battingTeam,
    });
  return awardFirst(draft, event, { t: out, hurried });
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
    const end = batter.play("dejected", from, "stand", 3.2);
    headIn(draft, "batter", { t: end - 0.6, team: event.battingTeam });
    if (event.endsHalf || vary.chance(0.25))
      draft.get("P").play("celebrate", calledAt + 0.6, "stand", 2.4);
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
  const fly = lofted(cross, cross + hang, crossing, to);
  draft.fly(...(flies ?? [fly]));
  if (recorded?.track) chaseFoul(draft, { track: recorded.track, contactAt: cross });
  if (flies) draft.dead(flies[flies.length - 1].t1, to);
  else if (rolls) {
    const stops = cross + hang + rolls.seconds;
    draft.fly(...bounces(fly, stops, rolls.to));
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
