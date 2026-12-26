import { fnv1a } from "../base";
import { colorDistance, colorsLookAlike } from "./colors";
import type { GeneratedLeagueTeam } from "./generateLeagueTeams";
import type { TeamColors } from "./types";

/** The same values as the team editor's swatches, so a generated team's colors show as picked. */
const COLORS = {
  navy: "#0b2a5b",
  midnight: "#12284b",
  slate: "#263746",
  blue: "#1757a6",
  sky: "#62b5e5",
  powder: "#a4c8e1",
  teal: "#0f6b73",
  aqua: "#00a3ad",
  forest: "#0a5c3a",
  kelly: "#00843d",
  lime: "#97c93d",
  yellow: "#ffd700",
  gold: "#f0b323",
  oldGold: "#e0a526",
  orange: "#e35205",
  burnt: "#c25a12",
  red: "#c8102e",
  crimson: "#9d1c2b",
  maroon: "#5c1f33",
  pink: "#e45c96",
  violet: "#7d55c7",
  purple: "#4b2a7b",
  rust: "#7a2b1d",
  vegas: "#b9a16b",
  cream: "#e8d9b5",
  white: "#f2f2f2",
  silver: "#a7b1b7",
  black: "#1d1d1f",
} as const;

type ColorName = keyof typeof COLORS;
/** Main color, then accent. */
type Pair = `${ColorName}/${ColorName}`;

const toColors = (pair: Pair): TeamColors => {
  const [primary, secondary] = pair.split("/") as [ColorName, ColorName];
  return { primary: COLORS[primary], secondary: COLORS[secondary] };
};

/** Every pair a new team can get. The accent always reads clearly on the main color. */
// prettier-ignore
const CLUB_PAIRS: readonly Pair[] = [
  "navy/red", "navy/gold", "navy/sky", "navy/orange", "navy/silver", "navy/pink",
  "blue/white", "blue/yellow", "blue/powder", "sky/navy", "sky/maroon", "powder/navy", "powder/crimson",
  "teal/gold", "teal/cream", "aqua/black", "aqua/navy",
  "forest/oldGold", "forest/cream", "kelly/yellow", "kelly/white",
  "lime/navy", "lime/purple", "yellow/black", "yellow/blue", "yellow/kelly",
  "gold/navy", "gold/maroon", "gold/rust", "orange/black", "orange/navy", "orange/cream",
  "burnt/midnight", "burnt/cream", "red/white", "red/gold", "red/black",
  "crimson/cream", "crimson/powder", "maroon/gold", "maroon/sky", "maroon/cream",
  "pink/navy", "pink/black", "violet/yellow", "violet/black",
  "purple/vegas", "purple/lime", "purple/orange", "purple/white",
  "rust/cream", "rust/gold", "rust/sky", "slate/sky", "slate/lime", "slate/orange",
  "silver/navy", "silver/red", "silver/purple",
  "black/orange", "black/gold", "black/red", "black/aqua", "black/lime", "black/silver",
];

/** Words of the generated names that suggest colors, best pair first. */
const NAME_PAIRS: readonly [words: string, pairs: readonly Pair[]][] = [
  ["foxes tigers", ["orange/black", "burnt/midnight", "black/orange"]],
  ["bison moose stags cubs bears", ["rust/cream", "burnt/cream", "rust/gold"]],
  ["otters", ["rust/cream", "burnt/cream", "maroon/cream", "sky/navy"]],
  ["lions", ["gold/maroon", "gold/navy", "yellow/black"]],
  ["owls", ["purple/vegas", "rust/cream", "slate/orange"]],
  ["hawks", ["maroon/gold", "black/gold", "rust/cream"]],
  ["ravens", ["black/silver", "purple/white", "silver/purple", "violet/black"]],
  ["larks gulls herons", ["powder/navy", "sky/navy", "silver/navy"]],
  ["wolves", ["slate/sky", "silver/navy", "black/silver"]],
  ["vipers", ["kelly/yellow", "lime/purple", "black/lime"]],
  ["marlins", ["blue/yellow", "aqua/navy", "navy/sky"]],
  ["kings", ["purple/vegas", "maroon/gold", "purple/white"]],
  ["knights sentinels", ["silver/navy", "black/silver", "slate/sky"]],
  ["suns", ["yellow/blue", "gold/navy", "yellow/black"]],
  ["comets novas nova pulsar", ["violet/yellow", "red/gold", "navy/gold"]],
  ["rockets launchers", ["red/white", "navy/orange", "blue/white"]],
  ["lasers ionics", ["black/aqua", "violet/yellow", "black/lime"]],
  ["pilots voyagers", ["sky/maroon", "blue/white", "navy/red"]],
  ["phantoms", ["violet/black", "black/silver", "silver/purple"]],
  ["rangers wardens cedar", ["forest/oldGold", "forest/cream", "kelly/white"]],
  ["pickle", ["kelly/white", "lime/navy", "kelly/yellow"]],
  ["banana", ["yellow/kelly", "yellow/black"]],
  ["waffle taco noodle pretzel biscuit", ["burnt/cream", "gold/rust", "rust/gold"]],
  ["donut cupcake", ["pink/navy", "pink/black"]],
  ["muffin", ["violet/yellow", "blue/powder"]],
  ["cocoa", ["rust/cream", "maroon/cream"]],
  ["gumbo", ["crimson/cream", "teal/gold", "maroon/gold"]],
];

const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^a-z]+/);

/** The nickname counts before the city, so Noodle Foxes are orange. */
const suggestedPairs = (nickname: string, city: string): Pair[] =>
  [...wordsOf(nickname), ...wordsOf(city)].flatMap(
    (word) => NAME_PAIRS.find(([words]) => words.split(" ").includes(word))?.[1] ?? [],
  );

type NamedTeam = Pick<GeneratedLeagueTeam, "city" | "nickname"> & {
  autogen: Pick<GeneratedLeagueTeam["autogen"], "baseSeed">;
};

const shuffledPairs = ({ city, nickname, autogen }: NamedTeam): Pair[] => {
  const order = (pair: Pair) => fnv1a(`${pair}:${city} ${nickname}:${autogen.baseSeed}`);
  return [...CLUB_PAIRS].sort((a, b) => (order(a) < order(b) ? -1 : 1));
};

/**
 * Colors for new generated teams, in the same order, unlike each other and unlike the ones in
 * `worn`. Teams whose name suggests a color choose first, so that nobody else takes it. Once every
 * main color is taken, teams differ in their accent. The same season seed gives the same colors,
 * and the random sequences of teams and games are never touched.
 */
export function pickClubColors(
  teams: readonly NamedTeam[],
  worn: readonly TeamColors[] = [],
): TeamColors[] {
  const taken = [...worn];
  const picked = new Map<NamedTeam, TeamColors>();
  const take = (team: NamedTeam, colors: TeamColors) => {
    taken.push(colors);
    picked.set(team, colors);
  };
  const isMainFree = ({ primary }: TeamColors) =>
    !taken.some((other) => colorsLookAlike(primary, other.primary));
  const looksLikeNobody = (colors: TeamColors) =>
    !taken.some(
      (other) =>
        colorsLookAlike(colors.primary, other.primary) &&
        colorsLookAlike(colors.secondary, other.secondary),
    );
  /** How far the main color is from the nearest one that is taken. */
  const room = ({ primary }: TeamColors) =>
    Math.min(...taken.map((other) => colorDistance(primary, other.primary)));

  // Everybody's first suggestion comes before anybody's second.
  const suggestions = teams.map((team) => suggestedPairs(team.nickname, team.city).map(toColors));
  const rounds = Math.max(0, ...suggestions.map((pairs) => pairs.length));
  for (let round = 0; round < rounds; round++) {
    for (const [i, team] of teams.entries()) {
      const colors = suggestions[i][round];
      if (colors && !picked.has(team) && isMainFree(colors)) take(team, colors);
    }
  }

  for (const team of teams) {
    if (picked.has(team)) continue;
    const choices = shuffledPairs(team).map(toColors);
    const different = choices.filter(looksLikeNobody);
    const farthest = (different.length > 0 ? different : choices).reduce((best, colors) =>
      room(colors) > room(best) ? colors : best,
    );
    take(team, choices.find(isMainFree) ?? farthest);
  }
  return teams.map((team) => picked.get(team)!);
}
