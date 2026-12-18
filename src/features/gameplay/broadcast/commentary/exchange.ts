import type { Facts } from "./facts";
import type { Clip } from "./voiceBank";

/** The fixed takes cover only outcomes that can be described without new names.
 * Retain device delivery for final scores, inning changes and manager actions. */
function lead({ outcome, runs, before, full }: Facts): Clip | undefined {
  switch (outcome.kind) {
    case "strikeout":
      return outcome.swung ? "swing" : "caught";
    case "double-play":
      return "doublePlay";
    case "single":
      return outcome.bunt ? undefined : "single";
    case "double":
      return "double";
    case "triple":
      return "triple";
    case "home-run":
      return ([undefined, "solo", "twoRun", "threeRun", "slam"] as const)[runs];
    case "groundout":
      return outcome.sacrificeBunt ? undefined : "ground";
    case "flyout":
      if (outcome.bunt || runs) return;
      return outcome.contact === "pop" ? "pop" : outcome.contact === "line" ? "line" : "fly";
    case "walk":
      return outcome.intentional ? undefined : runs ? "walkForced" : "walk";
    case "steal":
      return outcome.targetBase === 2 ? "steal" : undefined;
    case "caught-stealing":
      return "tag";
    case "foul":
      if (before.strikes === 2) return "foulTwo";
    // A foul with one strike can also bring the count full.
  }
  if (full && (before.balls !== 3 || before.strikes !== 2)) return "full";
}

function color({ before, after, full, batting, fielding, runs, outcome }: Facts): Clip | undefined {
  const [first, second, third] = after.baseLayout;
  const diff = after.score[batting] - after.score[fielding];
  if (runs) {
    // Keep the numerical score and team names in late innings.
    if (after.inning >= 7) return;
    if (diff === 0) return "tied";
    if (diff > 0 && before.score[batting] <= before.score[fielding]) return "newLead";
    if (diff === -1) return "squeeze";
    return;
  }
  if (full && (before.balls !== 3 || before.strikes !== 2)) {
    if (first && second && third) return "loaded";
    if (first && after.outs === 2) return "moving";
    return;
  }
  if (outcome.kind === "foul") return after.pitchKey % 3 === 0 ? "fought" : undefined;
  if (after.outs === 2 && before.outs < 2) {
    if (after.atBat === 1 && after.inning >= 9 && diff < 0) return "one";
    if (second || third) return "twoAway";
    if (outcome.kind === "double-play" && !first) return "dpEmpty";
  }
  if (after.outs === 1 && !before.outs && third && before.baseLayout[2]) return "firstOut";
  const advanced = after.baseLayout.some((occupied, base) => occupied && !before.baseLayout[base]);
  if (!advanced) return;
  if (first && second && third) return "loadedFresh";
  if (after.inning >= 7 && (third || second)) {
    if (diff === -1) return "tieRun";
    if (diff === 0) return "goAhead";
  }
  if (second && third) return "runners";
  if (first && third) return "corners";
  if (third && after.outs < 2) return "third";
  if (second && !first) return "second";
  if (
    !before.outs &&
    !before.baseLayout.some(Boolean) &&
    !after.outs &&
    !before.playLog.some((p) => p.inning === before.inning && p.half === batting)
  )
    return "leading";
  if (first && after.outs < 2 && !second && after.pitchKey % 2) return "doublePlayThreat";
}

export function recordedExchange(facts: Facts) {
  if (facts.halfChanged || facts.after.gameOver) return;
  const call = lead(facts);
  if (!call) return;
  return { call, analysis: color(facts) };
}
