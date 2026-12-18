import { resolveGamePitcherId } from "@feat/gameplay/context/rosterSelectors";
import { getSubstitutionRole } from "@feat/gameplay/context/substitutionRole";
import { Hit } from "@shared/constants/hitTypes";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";

import { type Facts, number, ordinal } from "./facts";
import type { PriorBatting, PriorPitching } from "./history";

const teens = [
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** Say .305 as “three oh five”, never “zero point three zero five”. */
export function spokenAverage(hits: number, atBats: number): string | undefined {
  if (!Number.isInteger(hits) || !Number.isInteger(atBats) || hits <= 0 || hits > atBats) return;
  const value = Math.round((hits * 1000) / atBats);
  if (value === 1000) return "a thousand";
  if (value === 0) return;
  const first = value >= 100 ? number(Math.floor(value / 100)) : "oh";
  const rest = value % 100;
  if (!rest) return first + " hundred";
  if (rest < 10) return first + " oh " + number(rest);
  if (rest < 20) return first + " " + teens[rest - 10];
  const ones = rest % 10;
  return first + " " + tens[Math.floor(rest / 10)] + (ones ? "-" + number(ones) : "");
}

function count(n: number, word: string) {
  return `${number(n)} ${word}${n === 1 ? "" : "s"}`;
}

function priorLine(name: string, stats: PriorBatting, scoringPosition: boolean) {
  const { hits, atBats, homers, rbi, walks, gamesPlayed } = stats;
  if (!gamesPlayed) return;
  if (scoringPosition && rbi > 0) return `Coming in, ${name} had driven in ${count(rbi, "run")}.`;
  const average = spokenAverage(hits, atBats);
  if (average) {
    const power = homers > 0 ? `, with ${count(homers, "homer")}` : "";
    return `${name} came in hitting ${average}${power}.`;
  }
  if (walks > 0)
    return `${name} drew ${count(walks, "walk")} in ${count(gamesPlayed, "prior game")}.`;
}

const previousResult = {
  [Hit.Single]: "singled",
  [Hit.Double]: "doubled",
  [Hit.Triple]: "tripled",
  [Hit.Homerun]: "homered",
  [Hit.Walk]: "walked",
} as const;

/** The hit and out logs are independent. The totals are knowable even when
 * the sequence isn't. A substitute never inherits the outgoing player's line. */
export function batterLine({ before, batting, player, history, batterId }: Facts, id = batterId) {
  const name = player(batting, id);
  if (!name) return;
  const stats = computeBattingStatsFromLogs(
    batting,
    before.playLog,
    before.strikeoutLog,
    before.outLog,
  )[id];
  const scoringPosition = Boolean(before.baseLayout[1] || before.baseLayout[2]);
  // Only the hit-and-walk log records both inning and order. Require the
  // independent plate-appearance counter to account for every result.
  const appearances = before.batterPlateAppearances[batting]?.[id];
  if (
    appearances &&
    stats &&
    stats.hits + stats.walks === appearances &&
    stats.atBats === stats.hits &&
    !stats.sacFlies &&
    !stats.strikeouts
  ) {
    const last = before.playLog.filter((row) => row.team === batting && row.playerId === id).at(-1);
    const result = last && previousResult[last.event];
    if (result)
      return `${name} ${result} ${appearances === 1 ? "the first time up" : "last time up"}.`;
  }
  if (stats?.atBats) {
    const extra = stats.homers
      ? "a home run"
      : stats.triples
        ? "a triple"
        : stats.doubles
          ? "a double"
          : undefined;
    const line = `${name} is ${stats.hits ? number(stats.hits) : "oh"} for ${number(stats.atBats)}`;
    if (extra) return `${line} with ${extra}.`;
    if (stats.rbi && scoringPosition)
      return `${name} has already driven in ${count(stats.rbi, "run")} today.`;
    if (stats.walks)
      return `${line} with ${stats.walks === 1 ? "a walk" : count(stats.walks, "walk")}.`;
    if (stats.strikeouts >= 2 && stats.strikeouts === stats.atBats)
      return stats.atBats === 2
        ? `${name} has struck out in both at-bats.`
        : `${name} has struck out in all ${number(stats.atBats)} at-bats.`;
    return `${line} today.`;
  }
  if (stats?.sacFlies) return `${name} drove in a run with a sacrifice fly earlier.`;
  if (stats?.walks) return `${name} walked earlier in the game.`;
  const career = history?.batting.get(id);
  return career && priorLine(name, career, scoringPosition);
}

function previousOutings(prior: PriorPitching, closeLead: boolean) {
  const { gamesPlayed, strikeoutsRecorded, walksAllowed, saves, outsPitched, earnedRuns } = prior;
  if (!gamesPlayed) return;
  const span = count(gamesPlayed, "prior outing");
  if (closeLead && saves > 0) return `${count(saves, "save")} in ${span}.`;
  if (strikeoutsRecorded > 0) return `${count(strikeoutsRecorded, "strikeout")} in ${span}.`;
  if (outsPitched > 0 && earnedRuns === 0) return `No earned runs in ${span}.`;
  if (walksAllowed > 0) return `${count(walksAllowed, "walk")} in ${span}.`;
}

/** One early opening for a starter's record, after the first matchup.
 * A pitching change resets the pitch count, so also verify the appearance. */
export function starterNote({
  before,
  after,
  fielding,
  pitcherId,
  player,
  history,
  outcome,
}: Facts) {
  const appearances = before.pitcherGameLog[fielding];
  if (
    !history ||
    appearances.length !== 1 ||
    appearances[0].pitcherId !== pitcherId ||
    before.pitcherPitchCount[fielding] !== 1 ||
    after.pitcherPitchCount[fielding] !== 2 ||
    before.pitcherBattersFaced[fielding] ||
    !["ball", "called-strike", "swinging-strike", "foul"].includes(outcome.kind)
  )
    return;
  const prior = history.pitching.get(pitcherId);
  const name = player(fielding, pitcherId);
  if (!prior || !name || !prior.gamesPlayed) return;
  if (prior.strikeoutsRecorded > 0 && prior.walksAllowed > 0)
    return `${name} came in with ${count(prior.strikeoutsRecorded, "strikeout")} against ${count(prior.walksAllowed, "walk")}.`;
  const note = previousOutings(prior, false);
  if (note) return `For ${name}, ${note.toLowerCase()}`;
}

function inherited(facts: Facts) {
  const { before } = facts;
  const bases = before.baseLayout.flatMap((taken, i) => (taken ? [ordinal(i + 1)] : []));
  if (!bases.length) return;
  const outs = ["nobody out", "one away", "two away"][before.outs];
  if (!outs) return;
  if (bases.length === 3) return `Bases loaded, ${outs}.`;
  return `${bases.length === 1 ? "A runner" : "Runners"} on ${bases.join(" and ")}, ${outs}.`;
}

export function changeContext(facts: Facts) {
  const { before, after, outcome, history, fielding, batting, batterId, player } = facts;
  if (outcome.kind !== "substitution") return;
  const role = getSubstitutionRole(outcome, before, after);
  if (role === "batter") return batterLine(facts, outcome.playerInId);
  if (
    role !== "pitcher" ||
    outcome.team !== fielding ||
    resolveGamePitcherId(after, fielding) !== outcome.playerInId
  )
    return;
  const current = player(batting, batterId);
  const prior = history?.pitching.get(outcome.playerInId);
  const lead = before.score[fielding] - before.score[batting];
  const note = prior && previousOutings(prior, before.inning >= 7 && lead > 0 && lead <= 3);
  const situation = note ?? inherited(facts);
  if (situation) return current ? `${situation} At the plate, ${current}.` : situation;
  const outgoing = before.pitcherGameLog[fielding].at(-1);
  const oldName = player(fielding, outcome.playerOutId);
  if (oldName && outgoing?.pitcherId === outcome.playerOutId && outgoing.pitchesThrown > 0)
    return `${oldName} leaves after ${number(outgoing.pitchesThrown)} ${outgoing.pitchesThrown === 1 ? "pitch" : "pitches"}.`;
  if (current) return `${current} at the plate for ${facts.team(batting)}.`;
}
