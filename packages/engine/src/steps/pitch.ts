import { batterBrain, pitcherBrain } from "../brains";
import type {
  AskMap,
  Call,
  Phase,
  PitchFlight,
  PitchPlan,
  PlayerId,
  Ruling,
  SwingAnswer,
} from "../contract";
import { batSide, battingRatings, pitcherShape, playerOf } from "../people";
import {
  buntAt,
  freshness,
  getsAway,
  guessArrival,
  hitsBatter,
  isStrike,
  swingAt,
  throwPitch,
  umpireSeesStrike,
} from "../physics";
import {
  awardFirst,
  canRunOnStrikeThree,
  countAfter,
  onlyCount,
  type PlayFact,
  ruleOnPlay,
  strikeout,
} from "../referee";
import { handsOf, isRunnerHeld, type PlayStart, startPlay, stepPlay } from "./play";
import { isHeld, playerSeat } from "./seats";
import {
  batterId,
  batterNow,
  batting,
  dice,
  emit,
  fielding,
  go,
  pitcherNow,
  type Work,
} from "./work";

type At<A extends Phase["at"]> = Extract<Phase, { at: A }>;

/** The pitcher picks a pitch. Stops when a person holds that seat. */
export const choosePitch = (work: Work, answer: AskMap["pitch"]["answer"] | null): void => {
  const { game } = work;
  const pitcher = pitcherNow(game);
  let plan: PitchPlan | null = answer;
  if (!plan) {
    const seat = playerSeat(fielding(game), pitcher.id);
    if (isHeld(game, seat)) {
      game.open = {
        id: `q${game.nextEvent}`,
        kind: "pitch",
        seat,
        context: { batter: batterId(game) },
        ifSilent: { kind: "fastball", target: { x: 0, y: 0 } },
      };
      emit(work, { type: "asked", question: game.open });
      return;
    }
    const d = dice(game);
    plan = pitcherBrain(game.now, pitcher.ratings, {
      kind: d.chance("kind"),
      side: d.chance("side"),
      height: d.chance("height"),
    });
  }
  go(work, { at: "delivery", plan });
};

export const deliver = (work: Work, { plan }: At<"delivery">): void => {
  const { game } = work;
  const pitcher = pitcherNow(game);
  const team = game.now.teams[fielding(game)];
  const fresh = freshness(team.pitches, pitcher.ratings.stamina) * pitcherShape(pitcher);
  const flight = throwPitch(
    plan,
    pitcher.ratings,
    battingRatings(batterNow(game)),
    fresh,
    dice(game),
  );
  team.pitches++;
  emit(work, { type: "pitch", pitcher: pitcher.id, batter: batterId(game), flight });
  const { going, bases } = game.now;
  if (going) {
    const from = bases.findIndex((r) => r?.id === going);
    emit(work, { type: "going", runner: going, to: from === 0 ? 2 : 3 });
  }
  go(work, { at: "flight", flight });
};

/** The batter swings or takes. Stops when a person holds that seat. */
export const chooseSwing = (
  work: Work,
  { flight }: At<"flight">,
  answer: SwingAnswer | null,
): void => {
  const { game } = work;
  const { now } = game;
  const batter = batterNow(game);
  const context = {
    kind: flight.kind,
    seen: flight.seen,
    arrives: flight.arrives,
    balls: now.balls,
    strikes: now.strikes,
  };
  const bunt = now.order === "bunt";
  let swing = answer;
  if (!swing) {
    const seat = playerSeat(batting(game), batter.id);
    if (isHeld(game, seat) && !bunt) {
      game.open = {
        id: `q${game.nextEvent}`,
        kind: "swing",
        seat,
        context,
        ifSilent: { swing: false },
      };
      emit(work, { type: "asked", question: game.open });
      return;
    }
    const d = dice(game);
    const strategy = now.style ?? now.teams[batting(game)].strategy;
    const timing = guessArrival(flight, battingRatings(batter), d);
    swing = batterBrain(context, now.order, strategy, timing, d.normal("eager"));
  }
  go(work, { at: "plate", flight, swing, bunt });
};

const live = (
  work: Work,
  from: Omit<PlayStart, "flight" | "going">,
  flight: PitchFlight,
  rest: Pick<At<"live">, "count" | "decided">,
): void => {
  const { game } = work;
  const play = startPlay(game, dice(game), {
    ...from,
    flight: flight.arrives,
    going: game.now.going,
  });
  if (play.infieldFly) emit(work, { type: "infieldFly" });
  for (const out of play.outs) emit(work, { type: "out", out });
  go(work, { at: "live", play, ...rest });
};

const dead = (work: Work, ruling: Ruling): void => {
  for (const out of ruling.outs) emit(work, { type: "out", out });
  go(work, { at: "dead", ruling, play: null });
};

/** The ball reaches the plate: a call, contact, or a pitch that hits the batter. */
export const atThePlate = (work: Work, { flight, swing, bunt }: At<"plate">): void => {
  const { game } = work;
  const { now } = game;
  const d = dice(game);
  const batter = batterNow(game);
  const pitcher = pitcherNow(game);
  const side = batSide(batter, pitcher);
  const { balls, strikes } = now;
  const say = (call: Call, correct = true) =>
    emit(work, { type: "call", call, count: { balls, strikes }, correct });

  let call: Exclude<Call, "inPlay" | "hitBatter">;
  if (!swing.swing && !bunt) {
    if (hitsBatter(flight.spot, side)) {
      say("hitBatter");
      return dead(work, awardFirst(now, batter.id, pitcher.id, "hitByPitch"));
    }
    const strike = umpireSeesStrike(flight.spot, d);
    call = strike ? "calledStrike" : "ball";
    say(call, strike === isStrike(flight.spot));
  } else {
    const strategy = now.style ?? now.teams[batting(game)].strategy;
    const ratings = battingRatings(batter);
    const result =
      bunt || !swing.swing
        ? buntAt(flight, ratings, d)
        : swingAt(flight, swing, ratings, side, strategy, d);
    if (result.hit === "fair") {
      say("inPlay");
      emit(work, { type: "contact", batter: batter.id, launch: result.launch });
      const { launch } = result;
      return live(work, { start: "contact", launch, batterRuns: true, bunt, outs: [] }, flight, {
        count: null,
        decided: null,
      });
    }
    call = result.hit === "foul" ? "foul" : "swingingStrike";
    say(call);
  }

  const after = countAfter(now, call, bunt);
  if (after.ends === "walk") return dead(work, awardFirst(now, batter.id, pitcher.id, "walk"));
  const catcher = now.teams[fielding(game)].fielders.C;
  const onBase = now.bases.some(Boolean);
  const away =
    call !== "foul" &&
    d.chance("away") < getsAway(flight.spot, playerOf(game.setup, fielding(game), catcher).ratings);
  const going = now.going !== null && call !== "foul";
  const count = after.ends ? null : { balls: after.balls, strikes: after.strikes };
  const start = away ? "loose" : "steal";
  const moving = { start, launch: null, bunt: false } as const;

  if (after.ends === "strikeout") {
    if (away && canRunOnStrikeThree(now))
      return live(work, { ...moving, batterRuns: true, outs: [] }, flight, {
        count,
        decided: "strikeout",
      });
    const out = strikeout(now, batter.id, catcher, 0);
    if (now.outs < 2 && ((away && onBase) || going))
      return live(work, { ...moving, batterRuns: false, outs: out.outs }, flight, {
        count,
        decided: "strikeout",
      });
    return dead(work, out);
  }
  if ((away && onBase) || going)
    return live(work, { ...moving, batterRuns: false, outs: [] }, flight, { count, decided: null });
  go(work, { at: "dead", ruling: onlyCount(now, after.balls, after.strikes), play: null });
};

/** One tick of a live ball, and the ruling once it is over. */
export const tickLive = (work: Work, phase: At<"live">): void => {
  const { game } = work;
  const { play, count, decided } = phase;
  const facts: PlayFact[] = [];
  const over = stepPlay(play, handsOf(game), dice(game), facts, isRunnerHeld(game));
  for (const fact of facts) emit(work, fact);
  if (!over) return;
  const { now, setup } = game;
  const ruling = ruleOnPlay(
    play,
    now,
    setup.rules,
    batterId(game),
    count,
    decided,
    pitcherNow(game).id,
  );
  go(work, {
    at: "dead",
    ruling,
    play: {
      steal: stealOf(play, now.going),
      errors: play.errors.map((e) => e.id),
      fieldedBy: play.fielders.find((f) => f.id === play.firstUp)?.spot ?? null,
      track: play.track,
    },
  });
};

const stealOf = (play: At<"live">["play"], going: PlayerId | null) => {
  if (play.start !== "steal" || !going) return null;
  const runner = play.runners.find((r) => r.id === going)!;
  const safe = runner.touched > runner.from;
  return { runner: going, to: (runner.from + 1) as 2 | 3, safe };
};
