import { getSubstitutionRole } from "@feat/gameplay/context/substitutionRole";

import { scoreLine } from "./analyst";
import type { Facts } from "./facts";
import { neuralAvailable } from "./neural";
import { reaction } from "./reaction";
import type { CommentaryPlan } from "./types";
import { availableClip, type Clip } from "./voiceBank";

function countCall({ outcome, before, after, full }: Facts, radio: boolean) {
  const repeat = outcome.kind === "foul" && before.strikes === 2;
  if (!radio && full && !repeat) return "full";
  const prefix = repeat
    ? "alive"
    : outcome.kind === "ball"
      ? "ball"
      : outcome.kind === "foul"
        ? "foul"
        : "strike";
  const take = availableClip(`${prefix}${after.balls}${after.strikes}`);
  if (repeat && !radio && (!take || after.pitchKey % 2 === 0)) return "foulTwo";
  return take;
}

/** Studio takes only cover facts known at the exact outcome. */
function lead(
  { outcome, runs, before, batting, fielding }: Facts,
  noDevice: boolean,
): Clip | undefined {
  switch (outcome.kind) {
    case "strikeout":
      return outcome.swung ? "swing" : before.outs < 2 && before.pitchKey % 2 ? "quietK" : "caught";
    case "double-play":
      return "doublePlay";
    case "single":
      if (outcome.bunt) return;
      return runs === 1 ? (availableClip("runSingle") ?? "single") : "single";
    case "double":
      return runs === 1 ? (availableClip("runDouble") ?? "double") : "double";
    case "triple":
      return runs === 1 ? (availableClip("runTriple") ?? "triple") : "triple";
    case "home-run": {
      const gap = before.score[fielding] - before.score[batting];
      if (before.inning >= 9 && gap >= 0 && gap <= runs) {
        const late = ([undefined, "lateSolo", "lateTwoRun", "lateThreeRun", "lateSlam"] as const)[
          runs
        ];
        if (late) return late;
      }
      return ([undefined, "solo", "twoRun", "threeRun", "slam"] as const)[runs];
    }
    case "groundout":
      if (outcome.sacrificeBunt) return noDevice ? availableClip("sacrifice") : undefined;
      return !runs && before.outs < 2 && before.pitchKey % 3 === 1 ? "quietGround" : "ground";
    case "fielder-choice":
      return noDevice ? availableClip("force") : undefined;
    case "flyout":
      if (outcome.bunt || runs) return;
      return outcome.contact === "pop"
        ? "pop"
        : outcome.contact === "line"
          ? "line"
          : before.outs < 2 && before.pitchKey % 2
            ? "quietFly"
            : "fly";
    case "walk":
      if (outcome.intentional) return noDevice ? availableClip("intentionalWalk") : undefined;
      return runs ? "walkForced" : "walk";
    case "steal":
      return outcome.targetBase === 2 ? "steal" : undefined;
    case "caught-stealing":
      return "tag";
  }
}

function color(
  { before, after, full, batting, fielding, runs, outcome }: Facts,
  noDevice: boolean,
): Clip | undefined {
  const [first, second, third] = after.baseLayout;
  const diff = after.score[batting] - after.score[fielding];
  if (runs) {
    // Preserve the numerical score where possible. A recorded tie or lead
    // change still matters late on hosts with no listed speech voices.
    if (after.inning >= 7 && !noDevice) return;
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
  if (outcome.kind === "foul")
    return before.strikes === 2 && after.pitchKey % 3 === 0 ? "fought" : undefined;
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

interface Options {
  paced: boolean;
  observation?: Clip;
  radio: boolean;
  detailed: boolean;
  noDevice: boolean;
  classic: boolean;
  routine: boolean;
  callText: string;
}

function inningBreak({ before, after }: Facts) {
  if (before.inning > 9) return;
  if (!before.atBat)
    return before.inning === 7 ? "stretch" : availableClip(`middle${before.inning}`);
  if (before.inning < 9) return availableClip(`end${before.inning}`);
  if (after.inning === 10) return "extras";
}

export function recordedExchange(
  facts: Facts,
  { radio, detailed, routine, callText, noDevice, classic, observation, paced }: Options,
): CommentaryPlan["recordings"] {
  const { outcome, before, after, walkOff } = facts;
  const take =
    !routine &&
    reaction(facts, { noDevice, local: neuralAvailable(), radio: radio && classic, paced });
  // A slow score render must still leave the recorded tie or lead change
  // available on a device without another voice. The live detail wins.
  if (take && take.detail && noDevice && outcome.kind === "home-run" && !after.gameOver)
    return { ...take, analysis: color(facts, noDevice) };
  if (take) return take;
  if (after.gameOver) {
    const homer = walkOff && outcome.kind === "home-run";
    const [away, home] = after.score;
    const winner =
      noDevice && home !== away ? availableClip(home > away ? "homeWins" : "awayWins") : undefined;
    if (winner && !homer) {
      const call = lead(facts, noDevice);
      return call
        ? { call, follow: winner, detail: scoreLine(facts) }
        : { call: winner, detail: callText };
    }
    if (
      !homer &&
      ![
        "groundout",
        "flyout",
        "strikeout",
        "double-play",
        "caught-stealing",
        "fielder-choice",
      ].includes(outcome.kind)
    )
      return;
    return {
      call: homer ? "walkOffHomer" : "finalOut",
      detail: homer ? scoreLine(facts) : callText,
    };
  }
  if (outcome.kind === "substitution") {
    if (!noDevice) return;
    const role = getSubstitutionRole(outcome, before, after);
    if (role === "lineup") return;
    const call = {
      pitcher: "newArm",
      batter: "pinchHitter",
      runner: "pinchRunner",
      defense: "defenseChange",
    } as const;
    return { call: call[role], detail: callText };
  }
  // There is no pitch to render over on an intentional pass. Start the
  // installed booth's call now and use its duration for the batter's name.
  if (outcome.kind === "walk" && outcome.intentional && !facts.runs && neuralAvailable()) {
    const detail =
      facts.batter === "the batter"
        ? undefined
        : after.baseLayout.every(Boolean)
          ? `${facts.batter} loads the bases for ${facts.team(facts.batting)}.`
          : `${facts.batter} takes first.`;
    return { call: "intentionalWalk", detail };
  }
  // A cold system voice can use most of the exchange on strike three.
  // Keep the recorded out available if the personalized reading is late,
  // leaving the analyst time for the inning and score. First-pitch outs
  // still need their named call because there may have been no introduction.
  const closingStrike = classic && facts.halfChanged && outcome.kind === "strikeout";
  if (detailed && !routine && !closingStrike) return;
  const call = routine ? countCall(facts, radio) : lead(facts, noDevice);
  if (!call) return;
  // 3D has its own synchronized, skippable inning-break clock.
  if (facts.halfChanged)
    return classic && noDevice ? { call, follow: inningBreak(facts) } : { call };
  if (detailed && ((!before.balls && !before.strikes) || facts.runs)) return { call };
  return { call, analysis: observation ?? color(facts, noDevice) };
}
