import { seededRandom, shuffle } from "../base";
import { FULL_ROSTER } from "./generateLeagueTeams";
import { CITIES, NICKNAMES } from "./nameConstants";
import { createPlayerNamer } from "./playerNames";
import { BATTING_POSITIONS } from "./positions";
import { splitBudgetNatural } from "./splitBudgetNatural";
import { HITTER_BAT_BUDGET, PITCHER_STAT_CAP } from "./statCaps";

export interface GeneratedPlayer {
  id: string;
  name: string;
  role: "batter" | "pitcher";
  position?: string;
  handedness?: "R" | "L" | "S";
  batting: { contact: number; power: number; speed: number; stamina: number };
  pitching?: { velocity: number; control: number; movement: number; stamina: number };
  pitchingRole?: "SP" | "RP" | "SP/RP";
}

export interface CustomTeamDraft {
  name: string;
  /** 2–3 char generated abbreviation derived from city + nickname. */
  abbreviation: string;
  city: string;
  nickname: string;
  roster: {
    lineup: GeneratedPlayer[];
    bench: GeneratedPlayer[];
    pitchers: GeneratedPlayer[];
  };
}

const seedToNumber = (seed: string | number): number => {
  if (typeof seed === "number") return seed >>> 0;
  const parsed = parseInt(seed, 36);
  if (Number.isFinite(parsed)) return parsed >>> 0;
  return seed.split("").reduce((acc, c) => ((acc << 5) - acc + c.charCodeAt(0)) | 0, 0) >>> 0;
};

const pickFrom = <T>(rng: () => number, arr: ReadonlyArray<T>): T =>
  arr[Math.floor(rng() * arr.length)];

export function generateDefaultCustomTeamDraft(seed: string | number): CustomTeamDraft {
  const rng = seededRandom(seedToNumber(seed));

  const city = pickFrom(rng, CITIES);
  const nickname = pickFrom(rng, NICKNAMES);

  /** Pick a batting handedness: 65% R, 25% L, 10% S. */
  const pickHandedness = (): "R" | "L" | "S" => {
    const r = rng();
    if (r < 0.65) return "R";
    if (r < 0.9) return "L";
    return "S";
  };

  const nextName = createPlayerNamer(String(seedToNumber(seed))).startTeam();

  /** Generate batting stats using the full HITTER_BAT_BUDGET budget, distributed naturally. */
  const randBatterStats = (): {
    contact: number;
    power: number;
    speed: number;
    stamina: number;
  } => {
    const [ec, ep, es] = splitBudgetNatural(rng, {
      budget: HITTER_BAT_BUDGET - 3 * 20,
      maxEach: 100 - 20,
    });
    return { contact: 20 + ec, power: 20 + ep, speed: 20 + es, stamina: 50 };
  };

  /** Generate pitching stats using the full PITCHER_STAT_CAP budget, distributed naturally. */
  const randPitcherPitchingStats = (): {
    velocity: number;
    control: number;
    movement: number;
    stamina: number;
  } => {
    const [ev, ec, em] = splitBudgetNatural(rng, {
      budget: PITCHER_STAT_CAP - 3 * 25,
      maxEach: 100 - 25,
    });
    return { velocity: 25 + ev, control: 25 + ec, movement: 25 + em, stamina: 60 };
  };

  // Shuffle batting positions so the batting order varies per seed.
  // All 9 required positions (including DH) are still present, just in a random order.
  const shuffledPositions = shuffle(rng, [...BATTING_POSITIONS]);

  const lineup: GeneratedPlayer[] = Array.from({ length: 9 }, (_, i) => ({
    id: `p_${seed}_L${i}`,
    name: nextName(),
    role: "batter" as const,
    position: shuffledPositions[i] ?? "DH",
    handedness: pickHandedness(),
    // Distribute the hitter budget naturally: each stat ≥ 20, total = HITTER_BAT_BUDGET exactly.
    batting: randBatterStats(),
  }));

  // Always a catcher, a middle infielder and a center fielder, so that somebody can take over
  // everywhere. The fourth is one more bat, and the order varies per seed.
  const benchPositions = shuffle(rng, [
    "C",
    pickFrom(rng, ["SS", "2B"]),
    "CF",
    pickFrom(rng, ["1B", "3B", "LF", "RF"]),
  ]);
  const bench: GeneratedPlayer[] = benchPositions.map((position, i) => ({
    id: `p_${seed}_B${i}`,
    name: nextName(),
    role: "batter" as const,
    position,
    handedness: pickHandedness(),
    // Distribute the hitter budget naturally: each stat ≥ 20, total = HITTER_BAT_BUDGET exactly.
    batting: randBatterStats(),
  }));

  // Five starters, then eight relievers, one of whom can also start.
  const { startingPitchers, reliefPitchers } = FULL_ROSTER;
  const bullpenRoles = shuffle(
    rng,
    Array.from({ length: reliefPitchers }, (_, i) => (i === 0 ? ("SP/RP" as const) : "RP")),
  );
  const roles = [...Array.from({ length: startingPitchers }, () => "SP" as const), ...bullpenRoles];
  const pitchers: GeneratedPlayer[] = roles.map((pitchingRole, i) => {
    return {
      id: `p_${seed}_P${i}`,
      name: nextName(),
      role: "pitcher" as const,
      position: pitchingRole === "SP" ? "SP" : "RP",
      pitchingRole,
      handedness: pickHandedness(),
      // Distribute the hitter budget naturally: each stat ≥ 20, total = HITTER_BAT_BUDGET exactly.
      batting: randBatterStats(),
      // Distribute the pitcher budget naturally: each stat ≥ 25, total = PITCHER_STAT_CAP exactly.
      pitching: randPitcherPitchingStats(),
    };
  });

  return {
    name: nickname,
    abbreviation: makeAbbreviation(city, nickname),
    city,
    nickname,
    roster: { lineup, bench, pitchers },
  };
}

/** Letters that nobody wants on a cap. */
const EMBARRASSING = new Set(
  "ASS BUM CUM DIE FAG FAT FUC FUK GAY HOE JAP KKK NIG PEE PIS POO PUS SEX SHT SOB STD TIT WTF".split(
    " ",
  ),
);

const firstLetters = (city: string, nickname: string): string => {
  const cityWords = city.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const nickChar = nickname.trim().toUpperCase()[0] ?? "X";
  if (cityWords.length >= 3) {
    return cityWords
      .slice(0, 3)
      .map((w) => w[0])
      .join("");
  }
  if (cityWords.length === 2) {
    return cityWords.map((w) => w[0]).join("") + nickChar;
  }
  // Single-word city: first 2 letters of city + first letter of nickname
  const c = cityWords[0] ?? "X";
  return (c.slice(0, 2) + nickChar).slice(0, 3);
};

/** The first letters of one name, without spelling something embarrassing. */
export const wordAbbreviation = (name: string): string => {
  const letters = name.toUpperCase().replace(/ /g, "");
  const start = letters.slice(0, 3);
  return EMBARRASSING.has(start) ? letters.slice(0, 2) : start;
};

/**
 * Derives a deterministic 2–3 char abbreviation from city + nickname.
 * Strategy:
 * - 3+ word city: first letter of each of the first 3 words.
 * - 2-word city: first letter of each word + first letter of nickname.
 * - Single-word city: first 2 letters of city + first letter of nickname.
 * - Letters that spell something embarrassing: first 3 letters of nickname.
 */
export function makeAbbreviation(city: string, nickname: string): string {
  const letters = firstLetters(city, nickname);
  if (!EMBARRASSING.has(letters)) return letters;
  return wordAbbreviation(nickname + letters);
}
