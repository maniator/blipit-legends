import { getSubstitutionRole } from "@feat/gameplay/context/substitutionRole";

import { scoreLine } from "./analyst";
import { observation } from "./banter";
import type { Facts } from "./facts";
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
function lead({ outcome, runs, before, batting, fielding }: Facts): Clip | undefined {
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
  }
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
  radio: boolean;
  detailed: boolean;
  routine: boolean;
  callText: string;
}

export function recordedExchange(
  facts: Facts,
  { radio, detailed, routine, callText }: Options,
): CommentaryPlan["recordings"] {
  const { outcome, before, after, walkOff } = facts;
  if (after.gameOver) {
    const homer = walkOff && outcome.kind === "home-run";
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
  if (detailed && !routine) return;
  const call = routine ? countCall(facts, radio) : lead(facts);
  if (!call) return;
  if (facts.halfChanged) return { call };
  if (detailed && ((!before.balls && !before.strikes) || facts.runs)) return { call };
  const note = observation(facts);
  return { call, analysis: note?.clip ?? color(facts) };
}
