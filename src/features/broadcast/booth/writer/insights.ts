import type { Handedness } from "@feat/gameplay/context/index";

import type { BoothMemory } from "./memory";
import { spokenPlayer } from "./names";
import { INSIGHT } from "./phrases/insights";
import type { Tokens } from "./tokens";
import type { BoothView } from "./view";
import { largestDeficit, teamHits } from "./view";
import { plural, spell } from "./words";

export interface Insight {
  bank: keyof typeof INSIGHT;
  /** Identity of the fact, so the same point is made once. */
  fact: string;
  /** Higher is more worth saying right now. */
  weight: number;
  tokens?: Tokens;
}

const handOf = (view: BoothView, team: 0 | 1, id: string): Handedness | undefined =>
  view.state.handednessByTeam[team]?.[id] ?? view.state.playerOverrides[team]?.[id]?.handedness;

const matchupInsights = (view: BoothView): Insight[] => {
  const { state, batter, pitcherId, batting, fielding } = view;
  const out: Insight[] = [];
  const bat = state.resolvedMods[batting]?.[batter.id];
  const arm = pitcherId ? state.resolvedMods[fielding]?.[pitcherId] : undefined;
  const add = (bank: Insight["bank"], who: string, weight: number, tokens?: Tokens) =>
    out.push({ bank, fact: `${bank}:${who}`, weight, tokens });

  if (bat && bat.powerMod >= 10) add("power", batter.id, 4);
  if (bat && bat.contactMod >= 10) add("contact", batter.id, 3);
  if (bat && bat.speedMod >= 10) add("speedBat", batter.id, 3);
  if (arm && pitcherId) {
    if (arm.velocityMod >= 10) add("velocity", pitcherId, 3);
    if (arm.controlMod >= 10) add("control", pitcherId, 3);
    if (arm.movementMod >= 10) add("movement", pitcherId, 3);
    const throws = handOf(view, fielding, pitcherId);
    const bats = handOf(view, batting, batter.id);
    if (throws && bats && throws !== "S") {
      const word = bats === "L" ? "lefty" : "righty";
      if (bats === throws) add("sameSide", `${batting}:${state.inning}`, 1.5, { sideWord: word });
      else if (bats !== "S") add("platoon", `${batting}:${state.inning}`, 1.5);
    }
  }
  const runnerId = state.baseRunnerIds[0];
  if (runnerId && !state.baseLayout[1]) {
    const mods = state.resolvedMods[batting]?.[runnerId];
    if (mods && mods.speedMod >= 10) {
      const runner = spokenPlayer(state, batting, runnerId).short;
      add("speedRunner", runnerId, 5, { runner });
    }
  }
  return out;
};

const batterInsights = (view: BoothView): Insight[] => {
  const { line, batter } = view;
  const out: Insight[] = [];
  const add = (bank: Insight["bank"], stamp: string, weight: number, tokens?: Tokens) =>
    out.push({ bank, fact: `${bank}:${batter.id}:${stamp}`, weight, tokens });
  if (line.homers > 0) add("homeredToday", String(line.homers), 5);
  if (line.hits >= 2) add("multiHit", String(line.hits), 5, { hitCount: spell(line.hits) });
  if (line.atBats >= 2 && line.hits === line.atBats) add("perfectDay", String(line.hits), 5);
  if (line.atBats >= 2 && line.hits === 0) {
    add("hitless0for", String(line.atBats), 3, { atBats: spell(line.atBats) });
  }
  if (line.strikeouts >= 2) {
    add("struckOutTwice", String(line.strikeouts), 4, { ks: spell(line.strikeouts) });
  }
  return out;
};

const pitchingInsights = (view: BoothView, memory: BoothMemory): Insight[] => {
  const { state, pitcherId, pitches, pitcherLine, fielding, batting } = view;
  const out: Insight[] = [];
  const add = (bank: Insight["bank"], stamp: string | number, weight: number, tokens?: Tokens) =>
    out.push({ bank, fact: `${bank}:${fielding}:${stamp}`, weight, tokens });
  if (pitcherId && pitches >= 45) {
    const mark = Math.floor(pitches / 15);
    add(pitches >= 90 ? "pitchCountHigh" : "pitchCount", `${pitcherId}:${mark}`, 4);
  }
  const ks = pitcherLine?.strikeoutsRecorded ?? 0;
  if (ks >= 5) add("strikeouts", `${pitcherId}:${ks}`, 4, { strikeouts: spell(ks) });
  // Only true if the logs cover the whole game, which older restored saves may not.
  const hits = teamHits(state, batting);
  if (state.inning >= 4 && memory.logsComplete(state)) {
    if (hits === 0) add(state.inning >= 7 ? "hitlessDeep" : "hitless", state.inning, 7);
    else if (hits <= 2 && state.inning >= 6) {
      add("fewHits", state.inning, 3, { hits: plural(hits, "hit") });
    }
  }
  const retired = memory.retiredInARow(fielding);
  if (retired >= 7) add("streak", retired, 5, { retired: spell(retired) });
  return out;
};

const runInsights = (view: BoothView): Insight[] => {
  const { state, margin, runnersOn, scoringPosition, batting, late } = view;
  const out: Insight[] = [];
  const add = (bank: Insight["bank"], stamp: string | number, weight: number, tokens?: Tokens) =>
    out.push({ bank, fact: `${bank}:${state.inning}${state.atBat}:${stamp}`, weight, tokens });

  if (runnersOn === 3) add(state.outs === 0 ? "loadedNobodyOut" : "loaded", 0, 6);
  if (scoringPosition && state.outs === 2) add("scoringTwoOut", 0, 4);
  if (state.baseLayout[2] && state.outs < 2) add("thirdLessThanTwo", 0, 5);
  if (state.baseLayout[0] && state.outs < 2) add("firstBaseDoublePlay", 0, 3);
  if (late || state.inning >= 6) {
    const need = -margin;
    if (need > 0 && need <= runnersOn) add("tyingRunOn", 0, 7);
    if (need > 0 && need === runnersOn + 1) add("tyingRunUp", view.batter.id, 6);
    const winning = need < runnersOn && margin <= 0;
    if (winning) add(state.inning >= 9 && batting === 1 ? "winningRunOn" : "goAheadOn", 0, 8);
    if (margin === 0 && late) add("tiedLate", 0, 4);
    if (Math.abs(margin) === 1 && late) add("oneRunLate", 0, 3);
  }
  if (Math.abs(margin) >= 6 && state.inning >= 5) {
    const leader = view.teams[state.score[0] > state.score[1] ? 0 : 1];
    add("bigLead", 0, 2, {
      leader: leader.short,
      "leader:have": leader.takesPluralVerb ? "have" : "has",
    });
  }
  const deficit = largestDeficit(state, batting);
  if (deficit >= 3 && margin >= 0) add("comeback", deficit, 5, { deficit: spell(deficit) });
  if (state.inning > 9) {
    // The placed runner is still where the rule put them only before anything else happens.
    const quiet = !state.inningRuns[batting][state.inning - 1];
    if (quiet && state.outs === 0 && state.baseLayout[1] && runnersOn === 1)
      add("extraRunner", 0, 6);
    add("extras", "once", 4);
  }
  return out;
};

const countInsights = (view: BoothView, memory: BoothMemory): Insight[] => {
  const { balls, strikes, inning } = view.state;
  const add = (bank: Insight["bank"], weight: number, tokens?: Tokens): Insight => ({
    bank,
    fact: `${bank}:${view.batter.id}:${inning}`,
    weight,
    tokens,
  });
  const seen = memory.pitchesThisAtBat();
  if (seen >= 7) return [add("longAtBat", 7, { seen: spell(seen) })];
  if (balls === 3 && strikes === 2) return [add("full", 3)];
  if ((balls === 2 && strikes === 0) || (balls === 3 && strikes === 1)) return [add("ahead", 2.5)];
  if (balls === 0 && strikes === 2) return [add("behind", 2.5)];
  return [];
};

/** Everything true and interesting right now, most interesting first. */
export const findInsights = (view: BoothView, memory: BoothMemory): Insight[] =>
  [
    ...runInsights(view),
    ...countInsights(view, memory),
    ...pitchingInsights(view, memory),
    ...batterInsights(view),
    ...matchupInsights(view),
  ].sort((a, b) => b.weight - a.weight);
