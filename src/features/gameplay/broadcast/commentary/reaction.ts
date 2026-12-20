import { scoreLine } from "./analyst";
import { type Facts, number, ordinal } from "./facts";
import type { CommentaryPlan } from "./types";

/** A performed call is short. Hand off the names and score as a single
 * thought so the second voice adds information instead of echoing it.
 * Never base this choice on player ratings or the simulated animation. */
export function reaction(
  facts: Facts,
  {
    noDevice,
    local,
    radio,
    paced,
  }: { noDevice: boolean; local: boolean; radio: boolean; paced: boolean },
): CommentaryPlan["recordings"] {
  const {
    outcome,
    before,
    after,
    batting,
    fielding,
    batter,
    runs,
    walkOff,
    team,
    player,
    pick,
    halfChanged,
  } = facts;
  const margin = before.score[batting] - before.score[fielding];
  const result = after.score[batting] - after.score[fielding];
  const late = before.inning >= 7;
  const pressure = late && Math.abs(margin) <= 1;
  const runnerInPosition = Boolean(before.baseLayout[1] || before.baseLayout[2]);
  const named = batter !== "the batter";
  const canReadScore = local || !noDevice;
  const homer = ["", "solo shot", "two-run homer", "three-run homer"][runs];
  const score = () => scoreLine(facts);
  // The name and run count already establish the lead change. Keep the
  // score short enough to follow the call, even with a full player name.
  const homerScore = () =>
    result > 0
      ? `${team(batting)}, ${number(after.score[batting])} to ${after.score[fielding] ? number(after.score[fielding]) : "nothing"}.`
      : score();
  const finish = () =>
    `${team(batting)}, ${number(after.score[batting])} to ${number(after.score[fielding])}!`;
  if (walkOff && outcome.kind === "home-run") {
    const swing = runs === 4 && before.baseLayout.every(Boolean) ? "grand slam" : homer;
    const who = named ? ` for ${batter}` : "";
    return {
      call: "walkOffHomer",
      detail: `A ${swing ?? "home run"}${who}! ${finish()}`,
    };
  }
  if (walkOff && canReadScore) {
    const hit = outcome.kind === "single" || outcome.kind === "double" || outcome.kind === "triple";
    const winningPlay = hit
      ? `A walk-off ${outcome.kind}${named ? " for " + batter : ""}!`
      : outcome.kind === "walk"
        ? "Ball four forces in the winning run!"
        : "";
    return { call: "walkOff", detail: winningPlay ? winningPlay + " " + finish() : score() };
  }
  if (after.gameOver) return;
  if (outcome.kind === "home-run" && runs > 0) {
    if (runs === 4 && before.baseLayout.every(Boolean)) {
      if (!canReadScore)
        return {
          call: "grandSlam",
          analysis: result === 0 ? "tied" : result > 0 && margin <= 0 ? "newLead" : "disbelief",
        };
      return {
        call: "grandSlam",
        detail: named ? `${batter} clears the bases. ${homerScore()}` : score(),
      };
    }
    // The trot leaves room for the device to name the hitter and give
    // the score. Keep the short run-count take for an unpaced late homer.
    if (!canReadScore || (!paced && !local && before.inning >= 9 && margin <= 0 && result >= 0))
      return;
    const dramatic = late && margin <= 0 && result >= 0;
    if (!homer) return;
    const detail = named
      ? `A ${homer} for ${batter}. ${homerScore()}`
      : `A ${homer}. ${homerScore()}`;
    return { call: dramatic || runs === 3 ? "bigHomer" : pick("gone", "bigHomer", "gone"), detail };
  }
  if (outcome.kind === "steal" || outcome.kind === "caught-stealing") {
    const safe = outcome.kind === "steal";
    const id = before.baseRunnerIds[outcome.targetBase - 2];
    const runner = id && player(batting, id);
    const bag = ordinal(outcome.targetBase);
    // At first and third the runner stealing second is behind the lead
    // runner. Account for that run when describing what he represents.
    const ahead = before.baseLayout.slice(outcome.targetBase).filter(Boolean).length;
    const tying = margin + ahead === -1 && late;
    const goAhead = margin + ahead === 0 && late;
    if (!runner && !pressure && outcome.targetBase === 2) return;
    const subject = runner || "The runner";
    let detail = safe ? `${subject} steals ${bag}.` : `${subject} is caught trying for ${bag}.`;
    if (safe && (tying || goAhead)) {
      const run = tying ? "tying" : batting === 1 && before.inning >= 9 ? "winning" : "go-ahead";
      detail = !runner
        ? `The ${run} run is at ${bag}.`
        : outcome.targetBase === 2
          ? `${runner} is the ${run} run.`
          : `${runner} is at ${bag} with the ${run} run.`;
    }
    if (!safe && halfChanged)
      detail = `The tag at ${bag} ends the ${before.atBat ? "inning" : "top half"}.`;
    if (safe && outcome.targetBase === 2) {
      // Give second its own call. The neural lead can name the runner,
      // while the installed recording already identifies the stolen base.
      if (runner && !tying && !goAhead)
        detail = ahead
          ? `${runner} puts two in scoring position.`
          : `${runner} is in scoring position.`;
      return { call: "steal", detail };
    }
    return { call: safe ? "stealSafe" : "caughtStealing", detail };
  }
  if (outcome.kind === "strikeout") {
    const jam = runnerInPosition && before.outs === 2 && Math.abs(margin) <= 2;
    const payoff = before.balls === 3 && before.strikes === 2;
    const looking = !outcome.swung && (payoff || before.outs === 2);
    if (!pressure && !jam && !looking) return;
    if (halfChanged && noDevice) return;
    let detail: string | undefined;
    if (jam && halfChanged) {
      const stranded = before.baseLayout.filter(Boolean).length;
      const left =
        stranded === 3
          ? "the bases loaded"
          : stranded === 2
            ? "two on"
            : `a runner at ${before.baseLayout[2] ? "third" : "second"}`;
      detail = radio
        ? `${before.atBat ? "End" : "Middle"} of the ${ordinal(before.inning)}. ${stranded === 3 ? "Three" : stranded === 2 ? "Two" : "One"} left on.`
        : `They leave ${left}.`;
    } else if (!outcome.swung && payoff && named)
      detail = `${batter} took that one on a full count.`;
    return { call: outcome.swung ? "swingingBig" : "caughtBig", detail };
  }
  if (noDevice) return;
  if (
    outcome.kind === "flyout" &&
    outcome.contact === "deep" &&
    !runs &&
    pressure &&
    before.outs === 2
  ) {
    return { call: "greatCatch", detail: halfChanged ? `That ends the half. ${score()}` : score() };
  }
  if (
    late &&
    runs &&
    margin <= 0 &&
    result >= 0 &&
    (outcome.kind === "single" || outcome.kind === "double" || outcome.kind === "triple")
  ) {
    const line = named
      ? `${batter} with the ${outcome.kind}.`
      : `A ${outcome.kind} brings in ${number(runs)}.`;
    const numbers =
      result === 0
        ? `${number(after.score[batting])} apiece.`
        : `${team(batting)}, ${number(after.score[batting])} to ${number(after.score[fielding])}.`;
    return { call: result === 0 ? "tieGame" : "leadChange", detail: line + " " + numbers };
  }
  // On Classic radio the lead has less than a second of pitch time
  // to prepare a scoring hit. The matched take calls the play while
  // the other speaker prepares the name and actual score.
  if (
    radio &&
    local &&
    named &&
    runs === 1 &&
    (outcome.kind === "single" || outcome.kind === "double" || outcome.kind === "triple") &&
    !(outcome.kind === "single" && outcome.bunt)
  ) {
    const leader = result > 0 ? batting : fielding;
    const other = 1 - leader;
    const high = number(after.score[leader]);
    const low = after.score[other] ? number(after.score[other]) : "nothing";
    const detail =
      result === 0
        ? `${batter} ties it at ${high}.`
        : `${batter} makes it ${high} to ${low}, ${team(leader)}.`;
    const call = { single: "runSingle", double: "runDouble", triple: "runTriple" } as const;
    return { call: call[outcome.kind], detail };
  }
}
