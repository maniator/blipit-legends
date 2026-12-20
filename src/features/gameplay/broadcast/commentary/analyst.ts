import { Hit } from "@shared/constants/hitTypes";

import { type Facts, number, ordinal } from "./facts";
import { changeContext, starterNote } from "./playerContext";

export function scoreLine(
  { before, after, team, walkOff, halfChanged, runs }: Facts,
  brief = false,
): string {
  const [away, home] = after.score;
  // Rotate by the half just completed, including when resuming a saved game.
  const half = (before.inning - 1) * 2 + before.atBat;
  if (halfChanged && !away && !home) {
    const scoreless = [
      "No score.",
      "Neither side has scored.",
      "Still scoreless.",
      "No runs yet.",
      "Still waiting for the first run.",
    ];
    return scoreless[half % scoreless.length];
  }
  if (away === home) return away ? `We're tied at ${number(away)}.` : "Still scoreless.";
  const leader = away > home ? 0 : 1;
  const trailing = after.score[1 - leader];
  const score = `${number(after.score[leader])} to ${trailing ? number(trailing) : "nothing"}`;
  if (brief && !after.gameOver) return `${team(leader)}, ${score}.`;
  if (walkOff) return `A walk-off win for ${team(1)}, ${score}!`;
  if (after.gameOver) return `A win for ${team(leader)}, ${score}!`;
  // Labels can be cities, plural nicknames or user-chosen names.
  if (halfChanged && !runs) {
    const name = team(leader);
    const leads = [
      `${name} in front, ${score}.`,
      `It's ${score} in favor of ${name}.`,
      `${name} ahead, ${score}.`,
      `A ${score} lead for ${name}.`,
      `${name} with the lead, ${score}.`,
      `${name}, ${score}.`,
    ];
    return leads[half % leads.length];
  }
  if (before.score[leader] <= before.score[1 - leader])
    return `That puts ${team(leader)} in the lead, ${score}.`;
  return `${team(leader)} on top, ${score}.`;
}

/** One observation at most. Leverage and game state take priority over statistics. */
export function analysisLine(facts: Facts, directedBreak = false): string | undefined {
  const {
    before,
    after,
    outcome,
    runs,
    full,
    halfChanged,
    team,
    batting,
    fielding,
    pitcher,
    pitcherId,
    batter,
    batterId,
  } = facts;
  if (runs) return scoreLine(facts);
  if (outcome.kind === "substitution") return changeContext(facts);
  if (halfChanged) {
    if (directedBreak && before.inning <= 9) {
      // The director names the inning. Once per inning is enough at 0–0.
      const [away, home] = after.score;
      if (!away && !home && !batting && before.inning <= 7) return;
      // Leave room for the stretch or an earlier scoring call. Keep the
      // ninth-inning stakes even if the score just changed.
      const stretch = !batting && before.inning === 7;
      const scored = after.inningRuns[batting][before.inning - 1];
      if (away !== home && before.inning < 9 && (stretch || scored)) return;
      return scoreLine(facts);
    }
    if (after.inning > 9 && after.baseLayout[1])
      return `${after.atBat ? "Bottom" : "Top"} of the ${ordinal(after.inning)}. A runner starts at second.`;
    const end = before.atBat ? "End" : "Middle";
    return `${end} of the ${ordinal(before.inning)}. ${scoreLine(facts)}`;
  }
  const [first, second, third] = after.baseLayout;
  const loaded = first && second && third;
  const gap = after.score[fielding] - after.score[batting];
  if (full && !(before.balls === 3 && before.strikes === 2)) {
    if (loaded) return "Bases loaded. A walk forces in a run.";
    if (after.outs === 2 && first) return "Two outs. The runner at first can go on the pitch.";
    if (after.inning >= 7 && Math.abs(gap) <= 1)
      return `Two strikes and no margin for error here in the ${ordinal(after.inning)}.`;
  }
  if (loaded && !before.baseLayout.every(Boolean)) return `Bases loaded for ${team(batting)}.`;
  const newRunner = after.baseLayout.some((taken, base) => taken && !before.baseLayout[base]);
  if (newRunner && after.inning >= 7 && (second || third) && (gap === 0 || gap === 1)) {
    const stake = gap === 1 ? "tying" : batting === 1 && after.inning >= 9 ? "winning" : "go-ahead";
    return `The ${stake} run is at ${third ? "third" : "second"}.`;
  }
  if (outcome.kind === "strikeout") {
    const entry = after.pitcherGameLog[fielding].at(-1);
    const n = entry?.strikeoutsRecorded;
    if (entry?.pitcherId === pitcherId && n && (n === 3 || n % 5 === 0))
      return `That's ${number(n)} strikeouts for ${pitcher}.`;
  }
  if (outcome.kind === "single" || outcome.kind === "double" || outcome.kind === "triple") {
    const hits = after.playLog.filter(
      (p) => p.team === batting && p.playerId === batterId && p.event !== Hit.Walk,
    ).length;
    if (hits >= 2) return `That's the ${ordinal(hits)} hit of the game for ${batter}.`;
    const teamHits = after.playLog.filter((p) => p.team === batting && p.event !== Hit.Walk).length;
    if (teamHits === 1 && after.inning >= 4) return `First hit of the game for ${team(batting)}.`;
    if (teamHits && teamHits % 5 === 0)
      return `That's ${number(teamHits)} hits for ${team(batting)}.`;
  }
  if (newRunner) {
    if (second && third) return "Two in scoring position.";
    if (first && third) return "Runners at the corners.";
    if (third && after.outs < 2) return "A fly ball could bring that run home.";
    if (second && !first) return "Now a single could bring the runner home.";
  }
  const workload = after.pitcherPitchCount[fielding];
  if (workload >= 50 && workload % 25 === 0 && workload !== before.pitcherPitchCount[fielding])
    return `That's ${workload} pitches for ${pitcher}.`;
  if (after.outs === 2 && before.outs < 2 && (second || third)) {
    if (second && third) return "Two away. A single could bring them both home.";
    return third
      ? "Two away. No chance for a sacrifice fly now."
      : "Two away. A hit could score that run from second.";
  }
  if (after.outs === 2 && before.outs < 2 && after.inning >= 9 && gap > 0 && batting === 1)
    return `${team(fielding)} are one out away.`;
  return starterNote(facts);
}
