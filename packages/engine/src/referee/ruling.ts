import type {
  BatterResult,
  LivePlay,
  OnBase,
  PlayerId,
  Rules,
  Ruling,
  Situation,
} from "../contract";
import { cancelsRuns } from "./live";

const HITS = [null, "single", "double", "triple", "homeRun"] as const;

/** Runs the home team still needs to win on this play, or null if a run can't end the game. */
export const runsToWin = (now: Situation, rules: Rules): number | null =>
  now.batting === 1 && now.inning >= rules.innings ? now.score[0] - now.score[1] + 1 : null;

/** What the official scorer calls the batter's part in the play. */
const judgeBatter = (play: LivePlay, batter: PlayerId, scored: number): BatterResult => {
  const firstError = play.errors[0]?.tick ?? Infinity;
  const bags = play.reached.filter((r) => r.id === batter);
  if (play.over === "fence") return "homeRun";
  if (play.infieldFly) return "out";
  if (play.caught) return play.outsBefore < 2 && scored > 0 ? "sacrificeFly" : "out";
  if (bags.length === 0) {
    const helped = play.runners.some((r) => r.from !== 0 && r.done !== "out" && r.touched > r.from);
    return play.bunt && helped && play.outsBefore + play.outs.length < 3 ? "sacrificeBunt" : "out";
  }
  if (play.outs.some((o) => o.how === "force")) return "fieldersChoice";
  // Bags reached after an error are the error's doing, not the batter's.
  const earned = bags.filter((r) => r.tick < firstError).length;
  if (earned === 0) return "error";
  return HITS[earned] ?? "single";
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
  const third = play.outsBefore + play.outs.length >= 3 ? play.outs[play.outs.length - 1]! : null;
  let scored = play.scored.filter(
    (s) => !third || (!cancelsRuns(play, third) && s.tick < third.tick),
  );
  const needed = runsToWin(now, rules);
  const cut = needed !== null && play.over !== "fence" && scored.length >= needed;
  if (cut) scored = scored.slice(0, needed);

  const was = (id: PlayerId): OnBase =>
    now.bases.find((r) => r?.id === id) ?? { id, pitcher, earned: true };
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
  const doublePlay = play.outs.length > 1;
  const inningShouldBeOver =
    play.outsBefore + now.missedOuts + play.outs.length + (reachedOnError ? 1 : 0) >= 3;
  const firstError = play.errors[0]?.tick ?? Infinity;
  const bases: Situation["bases"] = [null, null, null];
  for (const runner of play.runners)
    if (runner.done === null && runner.touched >= 1 && runner.touched <= 3) {
      const before = was(runner.id);
      bases[runner.touched - 1] = {
        ...before,
        earned: before.earned && !(runner.from === 0 && reachedOnError),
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
        earned: runner.earned && !inningShouldBeOver && s.tick < firstError,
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
  const mine: OnBase = { id: batter, pitcher, earned: true };
  const bases: Situation["bases"] = [mine, second, third];
  if (first) {
    bases[1] = first;
    if (second) {
      bases[2] = second;
      if (third)
        runs.push({
          id: third.id,
          pitcher: third.pitcher,
          earned: third.earned && now.outs + now.missedOuts < 3,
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
  outs: [{ id: batter, how: "strikeout", credit: [catcher], tick }],
  runs: [],
  bases: now.bases,
  batter: "strikeout",
  count: { balls: 0, strikes: 0 },
});
