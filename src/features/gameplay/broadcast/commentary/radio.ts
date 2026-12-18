import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";

import { type Facts, number, ordinal } from "./facts";

/** The logs track hits and outs separately. Report earlier results without
 * guessing which at-bat came last or assigning them to a replacement. */
export function matchup({ before, batting, batter, batterId, pitcher, pick }: Facts) {
  const stats = computeBattingStatsFromLogs(
    batting,
    before.playLog,
    before.strikeoutLog,
    before.outLog,
  )[batterId];
  if (stats?.atBats) {
    const extra = stats.homers
      ? "a home run"
      : stats.triples
        ? "a triple"
        : stats.doubles
          ? "a double"
          : undefined;
    const line = `${batter} is ${stats.hits ? number(stats.hits) : "oh"} for ${number(stats.atBats)}`;
    return extra ? `${line} with ${extra}.` : `${line} today.`;
  }
  if (stats?.walks) return `${batter} walked earlier in the game.`;
  const half = before.atBat ? "Bottom" : "Top";
  return pick(
    `${half} of the ${ordinal(before.inning)}. ${pitcher} faces ${batter}.`,
    `${pitcher} working to ${batter} here in the ${ordinal(before.inning)}.`,
  );
}

/** One short radio handoff. Score, side changes, finals and management
 * already have their own calls. Never describe an uncommitted next pitch. */
export function radioLine(facts: Facts): string | undefined {
  const { before, after, outcome, batting, player } = facts;
  if (outcome.kind === "shift" || outcome.kind === "substitution") return;
  if (["foul", "called-strike", "swinging-strike", "ball"].includes(outcome.kind)) {
    if (!before.balls && !before.strikes) return matchup(facts);
    return;
  }
  const bases = after.baseLayout.flatMap((taken, index) => (taken ? [ordinal(index + 1)] : []));
  const outs = ["Nobody out", "One away", "Two away"][after.outs];
  if (!outs) return;
  if (!bases.length) return `${outs}. Bases empty.`;
  if (bases.length === 3) return `${outs}, bases loaded.`;
  if (bases.length === 1) {
    const id = after.baseRunnerIds[after.baseLayout.findIndex(Boolean)];
    const runner = id && player(batting, id);
    if (runner && outcome.kind !== "steal" && runner !== facts.batter)
      return `${outs}. ${runner} at ${bases[0]}.`;
  }
  return `${outs}. ${bases.length > 1 ? "Runners" : "Runner"} on ${bases.join(" and ")}.`;
}
