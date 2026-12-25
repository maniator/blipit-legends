import type { State } from "@feat/gameplay/context/index";

import type { BoothLine } from "../types";
import type { Booth } from "./context";
import { color, pbp, PRIORITY } from "./context";
import { spokenPlayer, spokenTeam } from "./names";
import * as BREAK from "./phrases/breaks";
import { afterSeries } from "./seriesWin";
import type { Tokens } from "./tokens";
import { teamTokens } from "./tokens";
import { battingLines, largestDeficit } from "./view";
import { listOf, plural, spell } from "./words";

const inningsWords = (outs: number): string => {
  const whole = Math.floor(outs / 3);
  const part = ["", " and a third", " and two-thirds"][outs % 3];
  return `${spell(whole)}${part} ${whole === 1 && !part ? "inning" : "innings"}`;
};

interface Star {
  tokens: Tokens;
  bank: readonly string[];
}

/** A dominant start beats a big day at the plate; otherwise the winners' most productive bat. */
const pickStar = (state: State, winner: 0 | 1): Star | null => {
  const ace = [...(state.pitcherGameLog[winner] ?? [])].sort(
    (a, b) => b.outsPitched - a.outsPitched,
  )[0];
  if (ace && ace.outsPitched >= 18 && ace.runsAllowed <= 2 && ace.strikeoutsRecorded >= 5) {
    const runs =
      ace.runsAllowed === 0 ? "nothing across" : `only ${plural(ace.runsAllowed, "run")}`;
    return {
      bank: BREAK.STAR_PITCHER,
      tokens: {
        star: spokenPlayer(state, winner, ace.pitcherId).full,
        starLine: `${inningsWords(ace.outsPitched)}, ${plural(ace.strikeoutsRecorded, "strikeout")}, ${runs}`,
      },
    };
  }
  const value = (s: ReturnType<typeof battingLines>[string]) =>
    s.hits + s.doubles + s.triples * 2 + s.homers * 3 + s.rbi;
  const best = Object.entries(battingLines(state, winner)).sort(
    ([a, x], [b, y]) => value(y) - value(x) || (a < b ? -1 : 1),
  )[0];
  if (!best || best[1].hits === 0) return null;
  const [id, s] = best;
  const feats = [
    s.homers ? (s.homers === 1 ? "a home run" : plural(s.homers, "home run")) : "",
    s.triples ? (s.triples === 1 ? "a triple" : plural(s.triples, "triple")) : "",
    s.doubles ? (s.doubles === 1 ? "a double" : plural(s.doubles, "double")) : "",
    s.rbi ? (s.rbi === 1 ? "a run batted in" : `${spell(s.rbi)} runs batted in`) : "",
  ].filter(Boolean);
  const line = `${spell(s.hits)} for ${spell(s.atBats)}`;
  return {
    bank: BREAK.STAR,
    tokens: {
      star: spokenPlayer(state, winner, id).full,
      starLine: feats.length ? `${line}, with ${listOf(feats)}` : line,
    },
  };
};

export const final = (booth: Booth, state: State): BoothLine[] => {
  const { deck } = booth;
  const [away, home] = state.score;
  if (away === home) return [];
  const winner = away > home ? 0 : 1;
  const teams = [spokenTeam(state.teamLabels[0]), spokenTeam(state.teamLabels[1])];
  const deficit = largestDeficit(state, winner);
  const low = Math.min(away, home);
  const tokens: Tokens = {
    ...teamTokens("winner", teams[winner]),
    ...teamTokens("loser", teams[1 - winner]),
    hi: spell(Math.max(away, home)),
    lo: low === 0 ? "nothing" : spell(low),
    innings: state.inning > 9 ? spell(state.inning) : undefined,
    deficit: spell(deficit),
  };
  if (booth.seriesWon)
    return [
      ...afterSeries(booth, booth.seriesWon),
      ...pbp(deck.draw(BREAK.SIGN_OFF, tokens), "calm", PRIORITY.setup),
    ];
  const star = pickStar(state, winner);
  const call =
    deck.draw(BREAK.FINAL, tokens) ??
    deck.draw(BREAK.FINAL_WINNER, tokens) ??
    deck.draw(BREAK.FINAL_SCORE, tokens) ??
    deck.draw(BREAK.FINAL_PLAIN, tokens);
  return [
    ...pbp(call, "engaged", PRIORITY.call),
    ...pbp(deck.draw(BREAK.FINAL_EXTRA, tokens), "engaged", PRIORITY.setup),
    ...color(star && deck.draw(star.bank, star.tokens, { by: "color" }), "engaged", PRIORITY.setup),
    ...color(
      deficit >= 3 ? deck.draw(BREAK.COMEBACK_FINAL, tokens, { by: "color" }) : null,
      "engaged",
      PRIORITY.insight,
    ),
    ...pbp(deck.draw(BREAK.SIGN_OFF, tokens), "calm", PRIORITY.setup),
  ];
};
