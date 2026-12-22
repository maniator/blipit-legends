import type { SpokenTeam } from "./names";
import { positionOf, positionWord, spokenPlayer } from "./names";
import type { BoothView } from "./view";
import { ordinal, plural, spell } from "./words";

/** Values a template may use. A template naming a missing value is simply not eligible. */
export type Tokens = Record<string, string | undefined>;

export const BASE_WORDS = ["first", "second", "third"] as const;

export const teamTokens = (key: string, team: SpokenTeam): Tokens => ({
  [key]: team.short,
  [`${key}Full`]: team.full,
  [`${key}Bare`]: team.bare,
  // Verb endings: "{bat} lead{bat:s}" reads "the Foxes lead" or "Mesa leads".
  [`${key}:s`]: team.takesPluralVerb ? "" : "s",
  [`${key}:es`]: team.takesPluralVerb ? "" : "es",
  [`${key}:have`]: team.takesPluralVerb ? "have" : "has",
  [`${key}:are`]: team.takesPluralVerb ? "are" : "is",
  [`${key}:do`]: team.takesPluralVerb ? "do" : "does",
});

export const countWords = (balls: number, strikes: number): string => {
  if (balls === 3 && strikes === 2) return "three and two";
  const word = (n: number) => (n === 0 ? "oh" : spell(n));
  return balls > 0 && strikes === 0
    ? `${spell(balls)} and oh`
    : `${word(balls)} and ${word(strikes)}`;
};

export const scoreWords = (a: number, b: number): string => {
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return `${spell(hi)} to ${lo === 0 ? "nothing" : spell(lo)}`;
};

/** "The Foxes lead, four to three." — always true of the state it was given. */
export const standing = (view: BoothView): string => {
  const [away, home] = view.state.score;
  if (away === home) return away === 0 ? "no score" : `tied at ${spell(away)}`;
  const leader = view.teams[away > home ? 0 : 1];
  return `${leader.short} ${leader.takesPluralVerb ? "lead" : "leads"} it, ${scoreWords(away, home)}`;
};

export const runnersPhrase = (view: BoothView): string | undefined => {
  const on = view.state.baseLayout.map(Boolean);
  const n = view.runnersOn;
  if (n === 0) return undefined;
  if (n === 3) return "the bases loaded";
  if (n === 2) {
    if (on[0] && on[2]) return "runners at the corners";
    return `runners at ${on[0] ? "first" : "second"} and ${on[2] ? "third" : "second"}`;
  }
  const base = on.indexOf(true);
  const id = view.state.baseRunnerIds[base];
  const runner = id ? spokenPlayer(view.state, view.batting, id) : null;
  return runner?.named
    ? `${runner.short} at ${BASE_WORDS[base]}`
    : `a runner at ${BASE_WORDS[base]}`;
};

const todayLine = (view: BoothView): string | undefined => {
  const { atBats, hits, homers, triples, doubles, walks } = view.line;
  if (atBats === 0) return undefined;
  const extra =
    homers > 0
      ? `with ${homers === 1 ? "a home run" : plural(homers, "home run")}`
      : triples > 0
        ? "with a triple"
        : doubles > 0
          ? `with ${doubles === 1 ? "a double" : plural(doubles, "double")}`
          : walks > 0
            ? `with ${walks === 1 ? "a walk" : plural(walks, "walk")}`
            : "";
  return `${hits === 0 ? "oh" : spell(hits)} for ${spell(atBats)}${extra ? ` ${extra}` : ""}`;
};

const outsPhrase = (outs: number): string =>
  outs === 0 ? "nobody out" : outs === 1 ? "one out" : "two outs";

export const viewTokens = (view: BoothView): Tokens => {
  const { state, batter, pitcher } = view;
  const position = positionWord(positionOf(state, view.batting, batter.id));
  const lead = Math.abs(view.margin);
  const [away, home] = state.score;
  const leader = view.teams[away > home ? 0 : 1];
  return {
    ...teamTokens("bat", view.teams[view.batting]),
    ...teamTokens("field", view.teams[view.fielding]),
    ...teamTokens("away", view.teams[0]),
    ...teamTokens("home", view.teams[1]),
    batter: batter.short,
    batterFull: batter.full,
    batterLast: batter.last,
    // Only worth saying next to a real name; "the catcher, the catcher" is not.
    position: batter.named ? position : undefined,
    pitcher: pitcher?.short,
    pitcherFull: pitcher?.full,
    pitcherLast: pitcher?.last,
    count: countWords(state.balls, state.strikes),
    countDash: `${state.balls ? spell(state.balls) : "oh"}-${state.strikes ? spell(state.strikes) : "oh"}`,
    outs: outsPhrase(state.outs),
    inning: ordinal(state.inning),
    half: state.atBat === 0 ? "top" : "bottom",
    standing: standing(view),
    leaders: away !== home && leader.takesPluralVerb ? leader.short : undefined,
    homeCity: view.teams[1].city,
    score: away === home ? undefined : scoreWords(away, home),
    lead: lead > 0 ? spell(lead) : undefined,
    leadRuns: lead > 0 ? plural(lead, "run") : undefined,
    runners: runnersPhrase(view),
    loneBase: view.runnersOn === 1 ? BASE_WORDS[state.baseLayout.findIndex(Boolean)] : undefined,
    line: todayLine(view),
    ifWalkedOnly: flag(view.line.atBats === 0 && view.line.walks === 1),
    pitches: view.pitches > 0 ? spell(view.pitches) : undefined,
    pitchNumber: ordinal(view.pitches + 1),
  };
};

/** An empty value that makes a template eligible: "{ifLow}Low, {count}." */
export const flag = (on: boolean | undefined): string | undefined => (on ? "" : undefined);

const TOKEN = /\{([\w]+(?::\w+)?)\}/g;

export const canFill = (template: string, tokens: Tokens): boolean =>
  [...template.matchAll(TOKEN)].every(([, key]) => tokens[key] !== undefined);

/** "A slider", but "an off-speed pitch" and "a one-run lead". */
const VOWEL = /^(?!one\b|u)[aeio]/i;

export const fill = (template: string, tokens: Tokens): string =>
  template
    .replace(/\b([Aa]) (?=\{(\w+)\})/g, (_, article: string, key: string) =>
      VOWEL.test(tokens[key] ?? "") ? `${article}n ` : `${article} `,
    )
    .replace(TOKEN, (_, key: string) => tokens[key] ?? "");
