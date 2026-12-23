import type { Track } from "@blipit/engine";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import { headIn } from "./baserunning";
import { callIt, showCall } from "./calls";
import type { LiveBall, Shown } from "./inPlay";
import { roleOf } from "./inPlay";
import type { Delivery } from "./pitchSequence";
import { receivePitch, swingAsRecorded } from "./pitchSequence";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";
import type { LiveRecord } from "./trackPlay";
import { Defense } from "./trackPlay";
import { runAsRecorded } from "./trackRunners";

/** Metres off the ground under which a ball that starts a play is not in the catcher's mitt. */
const ON_THE_GROUND = 0.3;

/** A pitch that nobody hit and that somebody ran on all the same. */
interface GotAway extends LiveRecord {
  path: null;
  /** The catcher had it; what got away is the throw. */
  held: boolean;
}

/** True when the engine has the ball loose behind the plate from the start. */
const isLoose = ({ rows }: Track): boolean => rows[0][rows[0].length - 2] / 100 < ON_THE_GROUND;

/**
 * What there is to show of a pitch that got away, or null when nothing did. A pitch with a steal on
 * it comes without a track: the event of the steal has it.
 */
export const gotAwayOf = ({ recorded, outcome, result, moves }: PitchEvent): GotAway | null => {
  if (!recorded?.track?.rows.length || outcome === "in_play" || outcome === "foul") return null;
  if (recorded.call === "hitBatter" || result === "walk") return null;
  const { track, steps } = recorded;
  const held = !isLoose(track);
  const ran = moves.some(({ from, to }) => to !== from && from !== "batter");
  return held && !ran ? null : { path: null, track, steps, held };
};

/** One runner, one bag and one throw that somebody caught. */
const isPlainSteal = ({ moves, recorded, success }: StealEvent): boolean => {
  const { steps } = recorded!;
  const [move, ...others] = moves.filter(({ from, to }) => to !== from);
  const bag = (move?.from as number) + 1;
  const goes =
    move?.to === "out" ? move.outAt === undefined || move.outAt === bag : move?.to === bag;
  const throws = steps.filter(({ type }) => type === "threw").length;
  const caught = steps.every(({ type }) => type !== "misplayed");
  return goes && success === (move?.to !== "out") && others.length === 0 && throws === 1 && caught;
};

/**
 * What there is to show of a steal on which more happened than a throw and a tag, such as a ball
 * that got away or a second runner; null for all others.
 */
export const wildStealOf = (event: StealEvent): GotAway | null => {
  const { recorded } = event;
  if (!recorded?.track?.rows.length) return null;
  const held = !isLoose(recorded.track);
  if (held && isPlainSteal(event)) return null;
  // The picture before this one had the strikeout, if there was one.
  const steps = recorded.steps.filter(
    (step) => step.type !== "out" || step.out.how !== "strikeout",
  );
  return { path: null, track: recorded.track, steps, held };
};

/** A steal as the pitch it came on, for everything that asks how a pitch went. */
const asPitch = ({ kind: _, success: __, ...steal }: StealEvent): PitchEvent => ({
  ...steal,
  ...{ kind: "pitch", outcome: "ball", swung: false, contact: null, result: null },
  ...{ pitchType: null, location: null },
});

/** Seconds after the pitch until the umpire calls it. */
const CALLED = { swung: 0.35, taken: 0.5 };
/** Seconds after a third strike until a hitter who is out drops their head. */
const TAKES_IT_IN = 0.5;
/** Seconds after the pitch gets by until the picture goes from the plate to whoever is running. */
const FOLLOWS = 1.1;
/** Seconds after the last thing happened that the picture stays. */
const STAYS = 1;

/**
 * A wild pitch, a passed ball or a third strike that was not caught, and a throw on a steal that
 * got away: the ball, whoever goes after it and everybody who runs, as the engine recorded them.
 */
export const playGotAway = (
  draft: ScriptDraft,
  told: PitchEvent | StealEvent,
  {
    away,
    delivery,
    ...rest
  }: {
    away: GotAway;
    delivery: Delivery;
    vary: Cosmetic;
    stage: Stage | null;
    pacing: Shown;
  },
): number => {
  const steals = told.kind === "steal";
  const event = steals ? asPitch(told) : told;
  const batter = draft.get("batter");
  const { caught } = delivery;
  const swung = event.outcome === "swinging_strike";
  receivePitch(draft, delivery, { holds: away.held });
  const from = delivery.ballAt(caught);
  if (swung && event.recorded) {
    const end = swingAsRecorded(draft, delivery, event.recorded);
    batter.play("bat_recover", end);
  } else
    batter.sync({ motion: "bat_take", marker: "contact", at: delivery.cross, then: "bat_stance" });

  const struckOut = away.steps.some((step) => step.type === "out" && step.out.how === "strikeout");
  const calledAt = caught + (swung ? CALLED.swung : CALLED.taken);
  const pitch = event.outcome === "ball" ? "ball" : "strike";
  // The picture of the pitch before had the call.
  if (!steals) callIt(draft, "ump_plate", { t: calledAt, call: struckOut ? "strikeout" : pitch });
  if (struckOut) {
    const t = Math.max(calledAt + TAKES_IT_IN, batter.idleFrom);
    const end = batter.play("dejected", t, "stand", 2.4);
    headIn(draft, "batter", { t: end - 0.6, team: event.battingTeam });
  }

  // Whoever struck out has nothing to do with the rest of it.
  const moves = event.moves.filter((move) => !(struckOut && move.from === "batter"));
  const live: LiveBall = { draft, event: { ...event, moves }, contactAt: caught, ...rest };
  const defense = new Defense(live, away, { from, held: away.held });
  defense.run();
  const { settledAt, wonAt } = runAsRecorded(live, {
    play: away,
    caughtAt: null,
    byInfield: true,
    atBags: defense.atBags,
    outs: defense.outs,
    earliest: delivery.release - 0.4,
  });
  defense.goOn();
  draft.revealAt = Math.max(
    calledAt,
    wonAt === null ? settledAt : Math.min(settledAt, wonAt + 0.1),
  );
  draft.highlight = [Math.max(0, delivery.release - 1.5), draft.revealAt + 1.2];
  const runs = moves.find(({ to, from: base }) => to !== base);
  if (runs) draft.shot({ t: caught + FOLLOWS, kind: "infield_action", subject: roleOf(runs) });
  showCall(draft);
  const lastCatch = Math.max(...draft.ball.map(({ kind, t0 }) => (kind === "held" ? t0 : 0)));
  return Math.max(draft.revealAt + STAYS, lastCatch + 0.6, draft.call?.until ?? 0);
};
