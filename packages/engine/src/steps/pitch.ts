import { batterBrain, holdsUp, pitcherBrain } from "../brains";
import type {
  Call,
  CalledPitch,
  CheckedSwing,
  Foul,
  Game,
  Phase,
  PitchFlight,
  PitchPlan,
  PlayerId,
  Ruling,
  SwingAnswer,
} from "../contract";
import { batSide, pitcherShape, playerOf } from "../people";
import {
  battedPath,
  buntAt,
  foulKind,
  freshness,
  getsAway,
  guessArrival,
  hitsBatter,
  holdsTip,
  holdUp,
  isStrike,
  lateLook,
  ruleOnCheck,
  swingAt,
  throwPitch,
  umpireSeesStrike,
} from "../physics";
import {
  awardFirst,
  canRunOnStrikeThree,
  countAfter,
  errorsIn,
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
  batterRatings,
  batting,
  dice,
  emit,
  fielding,
  go,
  pitcherNow,
  type Work,
} from "./work";

type At<A extends Phase["at"]> = Extract<Phase, { at: A }>;

/** The answer a person gave to the question that was open, used once. */
const takeChosen = (game: Game): Game["chosen"] => {
  const { chosen } = game;
  game.chosen = null;
  return chosen;
};

/** The pitcher picks a pitch. Stops when a person holds that seat. */
export const choosePitch = (work: Work): void => {
  const { game } = work;
  const pitcher = pitcherNow(game);
  let plan = takeChosen(game) as PitchPlan | null;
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
    const { balls, strikes, thrown } = game.now;
    plan = pitcherBrain(
      {
        balls,
        strikes,
        thrown,
        throws: pitcher.throws,
        bats: batSide(batterNow(game), pitcher),
        ratings: pitcher.ratings,
      },
      {
        kind: d.chance("kind"),
        plan: d.chance("plan"),
        side: d.chance("side"),
        height: d.chance("height"),
      },
    );
  }
  go(work, { at: "delivery", plan });
};

export const deliver = (work: Work, { plan }: At<"delivery">): void => {
  const { game } = work;
  const pitcher = pitcherNow(game);
  const batter = batterNow(game);
  const team = game.now.teams[fielding(game)];
  const fresh = freshness(team.pitches, pitcher.ratings.stamina) * pitcherShape(pitcher);
  const flight = throwPitch(
    plan,
    {
      pitcher: pitcher.ratings,
      batter: batterRatings(game),
      sameSide: batSide(batter, pitcher) === pitcher.throws,
      fresh,
    },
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
export const chooseSwing = (work: Work, { flight }: At<"flight">): void => {
  const { game } = work;
  const { now } = game;
  const batter = batterNow(game);
  const context = {
    kind: flight.kind,
    seen: flight.seen,
    arrives: flight.arrives,
    balls: now.balls,
    strikes: now.strikes,
    sign: now.order,
  };
  let swing = takeChosen(game) as SwingAnswer | null;
  if (!swing) {
    const seat = playerSeat(batting(game), batter.id);
    if (isHeld(game, seat)) {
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
    const ratings = batterRatings(game);
    const timing = guessArrival(flight, ratings, now.thrown, d);
    swing = batterBrain(context, strategy, timing, d.chance("eager"), ratings.contact);
    const late = lateLook(flight, ratings, d);
    if (swing.swing === true && holdsUp(context, strategy, late, d.chance("regret")))
      swing = { ...swing, swing: "check" };
  }
  go(work, { at: "plate", flight, swing, bunt: swing.swing === "bunt" });
};

const live = (
  work: Work,
  from: Omit<PlayStart, "flight" | "going">,
  flight: PitchFlight,
  rest: Pick<At<"live">, "count" | "decided" | "pitch">,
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

/** The ball reaches the plate: a call, contact, or a pitch that hits the batter. */
export const atThePlate = (work: Work, { flight, swing, bunt }: At<"plate">): void => {
  const { game } = work;
  const { now } = game;
  const d = dice(game);
  const batter = batterNow(game);
  const pitcher = pitcherNow(game);
  const side = batSide(batter, pitcher);
  const { balls, strikes } = now;
  const catcher = now.teams[fielding(game)].fielders.C;
  const glove = playerOf(game.setup, fielding(game), catcher).ratings;
  let check: CheckedSwing | null = null;
  let foul: Foul | null = null;
  let pitch: CalledPitch = { flight, call: "ball", correct: true, check, foul };
  const say = (call: Call, correct = true) => {
    pitch = { flight, call, correct, check, foul };
    emit(work, { type: "call", call, count: { balls, strikes }, correct, check, foul });
  };
  emit(work, { type: "swing", batter: batter.id, answer: swing });
  const dead = (ruling: Ruling) => go(work, { at: "dead", ruling, play: null, pitch });

  let call: Exclude<Call, "inPlay" | "hitBatter">;
  const ratings = batterRatings(game);
  if (swing.swing === "check") {
    const held = holdUp(swing, ratings, d);
    check = { ...held, ...ruleOnCheck(held.reach, side, game.setup.umpires, d) };
  }
  if (swing.swing === false || check?.went === false) {
    if (hitsBatter(flight.spot, side)) {
      say("hitBatter");
      return dead(awardFirst(now, batter.id, pitcher.id, "hitByPitch"));
    }
    const strike = umpireSeesStrike(flight.spot, game.setup.umpires?.plate, d);
    call = strike ? "calledStrike" : "ball";
    say(call, strike === isStrike(flight.spot));
  } else {
    const strategy = now.style ?? now.teams[batting(game)].strategy;
    const result =
      swing.swing === "bunt"
        ? buntAt(flight, ratings, d)
        : swingAt(
            flight,
            swing,
            { batter: ratings, side, strategy, strikes, protect: now.order === "protect" },
            d,
          );
    // Off the bat it is a swing, whatever anyone thought of it.
    if (check && result.hit !== "miss") check = { ...check, went: true, by: "plate" };
    if (result.hit === "ball") {
      const { launch } = result;
      // In foul ground it is a foul or an out, and nobody knows which until it comes down.
      const isFoul = battedPath(launch, 0, game.setup.weather).leaves?.how === "foul";
      if (isFoul) pitch = { ...pitch, call: "inPlay", check };
      else say("inPlay");
      emit(work, { type: "contact", batter: batter.id, launch });
      return live(
        work,
        { start: "contact", launch, batterRuns: true, bunt, away: null, outs: [] },
        flight,
        {
          count: isFoul ? { balls, strikes: Math.min(2, strikes + 1) } : null,
          decided: null,
          pitch,
        },
      );
    }
    call = "swingingStrike";
    if (result.hit === "foul") {
      call = "foul";
      foul = { kind: foulKind(result.launch), launch: result.launch };
    } else if (result.hit === "tip") {
      const held = d.chance("tip") < holdsTip(flight.spot, glove);
      call = held ? "foulTip" : "foul";
      foul = { kind: held ? "tip" : "back", launch: result.launch };
    }
    say(call);
  }

  const after = countAfter(now, call, bunt);
  if (after.ends === "walk") return dead(awardFirst(now, batter.id, pitcher.id, "walk"));
  const onBase = now.bases.some(Boolean);
  const away =
    call !== "foul" && call !== "foulTip" && d.chance("away") < getsAway(flight.spot, glove);
  const going = now.going !== null && call !== "foul";
  const count = after.ends ? null : { balls: after.balls, strikes: after.strikes };
  const start = away ? "loose" : "steal";
  // One in the dirt or out of reach is on the pitcher.
  const far = Math.abs(flight.spot.x) > 1.7 || Math.abs(flight.spot.y) > 1.7;
  const loose = away ? (far ? "wildPitch" : "passedBall") : null;
  const moving = { start, launch: null, bunt: false, away: loose } as const;

  if (after.ends === "strikeout") {
    if (away && canRunOnStrikeThree(now))
      return live(work, { ...moving, batterRuns: true, outs: [] }, flight, {
        count,
        decided: "strikeout",
        pitch,
      });
    const out = strikeout(now, batter.id, catcher, 0);
    if (now.outs < 2 && ((away && onBase) || going))
      return live(work, { ...moving, batterRuns: false, outs: out.outs }, flight, {
        count,
        decided: "strikeout",
        pitch,
      });
    return dead(out);
  }
  if ((away && onBase) || going)
    return live(work, { ...moving, batterRuns: false, outs: [] }, flight, {
      count,
      decided: null,
      pitch,
    });
  dead(onlyCount(now, after.balls, after.strikes));
};

/** One tick of a live ball, and the ruling once it is over. */
export const tickLive = (work: Work, phase: At<"live">): void => {
  const { game } = work;
  const { play, decided } = phase;
  const facts: PlayFact[] = [];
  const over = stepPlay(play, handsOf(game), dice(game), facts, isRunnerHeld(game));
  for (const fact of facts) emit(work, fact);
  if (!over) return;
  const { now, setup } = game;
  let { count, pitch } = phase;
  if (play.foul) {
    // Now it is known whether it was only a strike.
    const call = play.over === "foul" ? "foul" : "inPlay";
    const launch = play.launch!;
    pitch = { ...pitch, call, foul: { kind: foulKind(launch), launch } };
    if (call === "inPlay") count = null;
    const { balls, strikes } = now;
    // A game saved in the middle of this play by an older version has no check.
    const { check = null, foul } = pitch;
    emit(work, { type: "call", call, count: { balls, strikes }, correct: true, check, foul });
  }
  // A bunt that goes foul is a third strike like any other.
  const buntedOut = play.over === "foul" && countAfter(now, "foul", play.bunt).ends === "strikeout";
  const ruling = buntedOut
    ? strikeout(now, batterId(game), now.teams[fielding(game)].fielders.C, play.tick)
    : ruleOnPlay(play, now, setup.rules, batterId(game), count, decided, pitcherNow(game).id);
  if (buntedOut) for (const out of ruling.outs) emit(work, { type: "out", out });
  const steal = stealOf(play, now.going);
  go(work, {
    at: "dead",
    ruling,
    pitch,
    play: {
      away: gotSomewhere(play, steal?.runner) ? play.away : null,
      steal,
      // A third strike takes away the life that a drop would have given.
      errors: buntedOut ? [] : errorsIn(play, ruling.batter).map((e) => e.id),
      fieldedBy: play.fielders.find((f) => f.id === play.firstUp)?.spot ?? null,
      launch: play.launch,
      landing: play.landing,
      track: play.track,
    },
  });
};

/** A pitch that got away counts only when someone moved up on it, a stolen base aside. */
const gotSomewhere = (play: At<"live">["play"], stealing: PlayerId | undefined): boolean =>
  play.runners.some((r) => r.done !== "out" && r.touched > r.from + (r.id === stealing ? 1 : 0));

const stealOf = (play: At<"live">["play"], going: PlayerId | null) => {
  if (play.start === "contact" || !going) return null;
  const runner = play.runners.find((r) => r.id === going)!;
  const safe = runner.touched > runner.from;
  // Went back in time, or never had to finish: neither a steal nor caught.
  if (!safe && runner.done !== "out") return null;
  return { runner: going, to: (runner.from + 1) as 2 | 3, safe };
};
