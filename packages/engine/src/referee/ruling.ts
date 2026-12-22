import type {
  BatterResult,
  LivePlay,
  OnBase,
  PlayerId,
  Rules,
  Ruling,
  Situation,
} from "../contract";
import { isOutfield } from "../people";
import { cancelsRuns } from "./live";

const HITS = [null, "single", "double", "triple", "homeRun"] as const;

/** Runs the home team still needs to win on this play, or null if a run can't end the game. */
export const runsToWin = (now: Situation, rules: Rules): number | null =>
  now.batting === 1 && now.inning >= rules.innings ? now.score[0] - now.score[1] + 1 : null;

/** What the official scorer calls the batter's part in the play. */
const judgeBatter = (play: LivePlay, batter: PlayerId, scored: number): BatterResult => {
  const bags = play.reached.filter((r) => r.id === batter);
  if (play.over === "fence") return "homeRun";
  if (play.infieldFly) return "out";
  if (play.caught) return play.outsBefore < 2 && scored > 0 ? "sacrificeFly" : "out";
  if (bags.length === 0) {
    const helped = play.runners.some((r) => r.from !== 0 && r.done !== "out" && r.touched > r.from);
    return play.bunt && helped && play.outsBefore + play.outs.length < 3 ? "sacrificeBunt" : "out";
  }
  const spotOf = (id: PlayerId | null) => play.fielders.find((f) => f.id === id)?.spot ?? "";
  const inside =
    play.firstUp !== null && spotOf(play.firstUp) !== "" && !isOutfield(spotOf(play.firstUp));
  // They went for someone else: on the way to first, or an infielder's play on a runner who
  // tried for the next bag (rule 9.05).
  const wentElsewhere = (o: LivePlay["outs"][number]) =>
    o.how === "force" ||
    (o.id !== batter &&
      (o.tick < bags[0]!.tick ||
        (inside && play.runners.some((r) => r.id === o.id && r.touched === r.from))));
  if (play.outs.some(wentElsewhere)) return "fieldersChoice";
  // An outfielder who bobbles a ball on the grass costs extra bases, not first base.
  const costly = play.errors.find(
    (e) => e.effort === "routine" && (e.inAir || !isOutfield(spotOf(e.id))),
  );
  // A fly comes down after the batter gets to first, but it should have been an out.
  if (costly && (costly.inAir || costly.tick <= bags[0]!.tick)) return "error";
  // Nothing beyond first is a hit if an infielder had the ball, or after a mistake.
  const until = play.errors.find((e) => e.effort === "routine")?.tick ?? Infinity;
  const earned = inside ? 1 : Math.max(1, bags.filter((r) => r.tick < until).length);
  return HITS[earned] ?? "single";
};

/**
 * The mistakes that were errors: those that let someone reach a bag they would not have reached.
 * A bobble that costs nothing is no error.
 */
export const errorsIn = (play: LivePlay, result: BatterResult | null): LivePlay["errors"] => {
  const hit = HITS.indexOf(result as (typeof HITS)[number]);
  const natural = Math.max(1, hit);
  const ordinary = play.errors.filter((e) => e.effort === "routine");
  // A foul fly that should have been caught gave the batter another life.
  if (play.over === "foul") return ordinary;
  return ordinary.filter((e, i) => {
    if (result === "error" && i === 0) return true;
    return play.reached.some((r) => {
      const runner = play.runners.find((one) => one.id === r.id);
      if (!runner || runner.done === "out" || r.tick < e.tick) return false;
      return r.bag > (runner.from === 0 ? Math.max(0, hit) : runner.from + natural);
    });
  });
};

/** Turns a finished live play into outs, runs, bases and the batter's result. */
export const ruleOnPlay = (
  play: LivePlay,
  now: Situation,
  rules: Rules,
  batter: PlayerId,
  /** The count after the pitch, or null when the batter's turn is over. */
  count: { balls: number; strikes: number } | null,
  /** Already decided by the pitch, such as a strikeout. */
  decided: BatterResult | null,
  pitcher: PlayerId,
): Ruling => {
  // A foul that nobody caught: everyone goes back.
  if (play.over === "foul" && count) return onlyCount(now, count.balls, count.strikes);
  const third = play.outsBefore + play.outs.length >= 3 ? play.outs[play.outs.length - 1]! : null;
  let scored = play.scored.filter(
    (s) => !third || (!cancelsRuns(play, third) && s.tick < third.tick),
  );
  const needed = runsToWin(now, rules);
  const cut = needed !== null && play.over !== "fence" && scored.length >= needed;
  if (cut) scored = scored.slice(0, needed);

  const was = (id: PlayerId): OnBase =>
    now.bases.find((r) => r?.id === id) ?? { id, pitcher, earned: !now.spared };
  const batterRan = play.start === "contact";
  let result = decided ?? (batterRan ? judgeBatter(play, batter, scored.length) : null);
  if (cut && batterRan) {
    // On a game-ending hit the batter gets only as many bases as the winning run needed.
    const winner = scored[scored.length - 1]!.id;
    const from = play.runners.find((r) => r.id === winner)!.from;
    const bases = result === "double" ? 2 : result === "triple" ? 3 : 1;
    if (result === "single" || result === "double" || result === "triple")
      result = HITS[Math.max(1, Math.min(bases, 4 - from))]!;
  }

  const reachedOnError = result === "error";
  // A foul fly that was dropped before should have been an out by now.
  const batterOut = play.outs.some((o) => o.id === batter);
  const letOff = reachedOnError || (now.spared && !batterOut);
  // No run is batted in on a grounder into a double play.
  const doublePlay = !play.caught && play.outs.length > 1;
  /** Outs there should have been by then, had every play been made. */
  const outsBy = (tick: number) =>
    play.outsBefore +
    now.missedOuts +
    play.outs.filter((o) => o.tick <= tick).length +
    (letOff ? 1 : 0);
  const firstError = play.away === "passedBall" ? 0 : (errorsIn(play, result)[0]?.tick ?? Infinity);
  const gift = reachedOnError || play.away === "passedBall";
  const bases: Situation["bases"] = [null, null, null];
  for (const runner of play.runners)
    if (runner.done === null && runner.touched >= 1 && runner.touched <= 3) {
      const before = was(runner.id);
      bases[runner.touched - 1] = {
        ...before,
        earned: before.earned && !(runner.from === 0 && gift),
      };
    }
  if (result === "fieldersChoice") {
    // The batter takes the place, and the pitcher, of the runner who was forced out.
    const forced = play.outs.find((o) => o.how === "force");
    const mine = bases.find((r) => r?.id === batter);
    if (forced && mine) {
      const gone = was(forced.id);
      mine.pitcher = gone.pitcher;
      mine.earned = gone.earned;
    }
  }
  return {
    outs: play.outs,
    runs: scored.map((s) => {
      const runner = was(s.id);
      return {
        id: s.id,
        pitcher: runner.pitcher,
        earned: runner.earned && outsBy(s.tick) < 3 && s.tick < firstError,
        battedIn: batterRan && !reachedOnError && !doublePlay && s.tick < firstError,
      };
    }),
    bases,
    batter: result,
    count: count ?? { balls: 0, strikes: 0 },
  };
};

/** Everyone who has to moves up one: a walk or a hit batter. */
export const awardFirst = (
  now: Situation,
  batter: PlayerId,
  pitcher: PlayerId,
  result: "walk" | "intentionalWalk" | "hitByPitch",
): Ruling => {
  const [first, second, third] = now.bases;
  const runs: Ruling["runs"] = [];
  const mine: OnBase = { id: batter, pitcher, earned: !now.spared };
  const bases: Situation["bases"] = [mine, second, third];
  if (first) {
    bases[1] = first;
    if (second) {
      bases[2] = second;
      if (third)
        runs.push({
          id: third.id,
          pitcher: third.pitcher,
          earned: third.earned && now.outs + now.missedOuts + (now.spared ? 1 : 0) < 3,
          battedIn: true,
        });
    }
  }
  return { outs: [], runs, bases, batter: result, count: { balls: 0, strikes: 0 } };
};

/** Nobody moved: a ball, a strike or a foul. */
export const onlyCount = (now: Situation, balls: number, strikes: number): Ruling => ({
  outs: [],
  runs: [],
  bases: now.bases,
  batter: null,
  count: { balls, strikes },
});

export const strikeout = (
  now: Situation,
  batter: PlayerId,
  catcher: PlayerId,
  tick: number,
): Ruling => ({
  outs: [{ id: batter, how: "strikeout", credit: [catcher], at: null, tick }],
  runs: [],
  bases: now.bases,
  batter: "strikeout",
  count: { balls: 0, strikes: 0 },
});
