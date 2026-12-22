import { batterSpot, distance } from "@feat/broadcast/field/geometry";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import { flight } from "./ballistics";
import { headIn, PAST_HOME, settleOnBag } from "./baserunning";
import { callIt } from "./calls";
import type { Cosmetic } from "./cosmetic";
import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import { intoTheSeats } from "./intoTheSeats";
import type { Delivery } from "./pitchSequence";
import { receivePitch, swingAt } from "./pitchSequence";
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

/** A pitch nobody puts in play. Returns when the action is over. */
export const playTaken = (
  draft: ScriptDraft,
  event: PitchEvent,
  { delivery, vary, hurried }: { delivery: Delivery; vary: Cosmetic; hurried: boolean },
): number => {
  const { outcome, result } = event;
  const batter = draft.get("batter");
  receivePitch(draft, delivery);
  if (outcome === "swinging_strike") {
    const miss = vary.pick([-1, 1]) * vary.range(0.1, 0.2);
    batter.play("bat_recover", swingAt(draft, delivery, { miss }));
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

/** Contact, but out of play. */
export const playFoul = (
  draft: ScriptDraft,
  event: PitchEvent,
  { delivery, vary, hurried }: { delivery: Delivery; vary: Cosmetic; hurried: boolean },
): number => {
  const { cross, crossing } = delivery;
  const batter = draft.get("batter");
  const late = batterSpot("R")[0] * batter.where(cross).at[0] > 0 ? 1 : -1;
  const kind = vary.pick(["back", "back", "stands", "chopper"] as const);
  batter.play("bat_recover", swingAt(draft, delivery, { loft: kind === "chopper" ? -1 : 1 }));
  const hang = { back: 1.1, stands: vary.range(2.6, 3.8), chopper: 1.6 }[kind];
  const to = {
    back: [vary.range(-6, 6), vary.range(5, 9), 17] as const,
    stands: intoTheSeats([late * vary.range(38, 52), vary.range(5, 10), vary.range(-24, -4)]),
    chopper: [late * vary.range(14, 24), 0.04, vary.range(-10, 2)] as const,
  }[kind];
  draft.fly(flight(cross, cross + hang, crossing, to));
  draft.dead(cross + hang, to);
  draft.sound(cross, "bat_foul", crossing, 0.9);
  if (kind === "back") draft.sound(cross + hang, "backstop", to, 0.5);
  // Both arms go up on every foul. The picture stays home for one that goes straight back.
  if (kind === "back") draft.shot({ t: cross + 0.4, kind: "batter_close", subject: "ump_plate" });
  callIt(draft, "ump_plate", { t: cross + 0.75, call: "foul", silent: kind !== "back" });
  draft.revealAt = cross + Math.min(1.2, hang);
  draft.highlight = [Math.max(0, delivery.release - 1), cross + 1.5];
  // Nobody follows the camera back from the seats: cut home to whoever is getting ready again.
  // Unless the fans are worth watching: now and then see who comes up with it.
  const linger = kind === "stands" && !hurried && vary.chance(0.5) ? 3 : 0.5;
  const back = cross + hang + (kind === "back" ? 0.9 : linger);
  // The umpire hands out a fresh ball, but not while the camera is still on the old one.
  draft.hold(kind === "back" ? cross + hang + 0.6 : back + 0.1, "C", "throwing");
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
