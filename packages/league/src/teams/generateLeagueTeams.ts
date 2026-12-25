import { fnv1a, seededRandom } from "../base";
import { buildRoster } from "./checkRoster";
import { createPlayerNamer } from "./playerNames";
import type { TeamRoster } from "./types";

/**
 * Which word lists the team names come from. It also goes up when the same seed starts giving
 * different teams. Saved teams keep the version, and the players, that they were made with.
 * Versions 5 and 6 are for teams of 26 players: 5 has enough names for 8 teams, 6 for 16. Versions 3
 * and 4 have the same names, and were for teams of 20. Versions 1 and 2 make no new teams.
 */
export type AutogenVersion = 3 | 4 | 5 | 6;

/** The generator that has enough names for a season of this many teams. */
export const autogenVersionFor = (teamsInSeason: number): AutogenVersion =>
  teamsInSeason > 8 ? 6 : 5;

export type AutogenTheme = "classic" | "scifi" | "whimsical" | "mix";
export type AutogenParity = "balanced" | "mixed" | "random";

export interface RosterMinimums {
  lineup: number;
  bench: number;
  startingPitchers: number;
  reliefPitchers: number;
}

/** As many players as a big league team, split the way most of them do it. */
export const FULL_ROSTER: Readonly<RosterMinimums> = {
  lineup: 9,
  bench: 4,
  startingPitchers: 5,
  reliefPitchers: 8,
};

export interface GenerateLeagueTeamsOptions {
  count: number;
  theme: AutogenTheme;
  parity: AutogenParity;
  masterSeed: string;
  autogenSubSeed: string;
  /** Left out, the first one, whose teams the recorded tests know. */
  version?: AutogenVersion;
  rosterMinimums: RosterMinimums;
  idFactory?: {
    teamId?: (index?: number) => string;
    playerId?: (index?: number) => string;
  };
}

export interface AutogenMarker {
  /** Teams saved long ago have a version that makes no new ones. */
  version: number;
  theme: AutogenTheme;
  parity: AutogenParity;
  baseSeed: string;
}

export interface GeneratedLeagueTeam {
  id: string;
  name: string;
  abbreviation: string;
  city: string;
  nickname: string;
  slug: string;
  roster: TeamRoster;
  autogen: AutogenMarker;
  metadata: { tags: string[] };
  statsProfile: string;
}

const CLASSIC_CITIES = [
  "Albany",
  "Boise",
  "Cedar",
  "Dover",
  "Erie",
  "Fresno",
  "Galena",
  "Helena",
  "Ithaca",
  "Juneau",
  "Kenmore",
  "Laredo",
  "Mesa",
  "Nashua",
  "Ogden",
  "Peoria",
  "Quincy",
  "Reno",
  "Salem",
  "Toledo",
  "Utica",
  "Ventura",
  "Waco",
  "Yakima",
];
const CLASSIC_NICKS = [
  "Foxes",
  "Owls",
  "Cubs",
  "Bears",
  "Hawks",
  "Stags",
  "Larks",
  "Otters",
  "Wolves",
  "Kings",
  "Marlins",
  "Bison",
  "Pilots",
  "Comets",
  "Ravens",
  "Tigers",
  "Suns",
  "Knights",
  "Rockets",
  "Herons",
  "Vipers",
  "Lions",
  "Moose",
  "Gulls",
];
const SCIFI_CITIES = [
  "Vega",
  "Andromeda",
  "Orion",
  "Europa",
  "Titan",
  "Ceres",
  "Nova",
  "Pulsar",
  "Zenith",
  "Kepler",
  "Altair",
  "Sirius",
];
const SCIFI_NICKS = [
  "Pilots",
  "Wardens",
  "Rangers",
  "Ionics",
  "Voyagers",
  "Sentinels",
  "Lasers",
  "Orbiters",
  "Comets",
  "Drones",
  "Novas",
  "Phantoms",
];
const WHIMSICAL_CITIES = [
  "Pickle",
  "Waffle",
  "Muffin",
  "Noodle",
  "Taco",
  "Banana",
  "Donut",
  "Pretzel",
  "Cocoa",
  "Biscuit",
  "Cupcake",
  "Gumbo",
];
const WHIMSICAL_NICKS = [
  "Jugglers",
  "Stompers",
  "Whistlers",
  "Bouncers",
  "Wigglers",
  "Zoomers",
  "Paddlers",
  "Nibblers",
  "Hoppers",
  "Twirllers",
  "Launchers",
  "Scooters",
];

// For 16 teams. The first three letters of a nickname are the team's abbreviation.
const CLASSIC_CITIES_16 = [
  "Akron",
  "Albany",
  "Bangor",
  "Boise",
  "Canton",
  "Cedar",
  "Dover",
  "Durham",
  "Elmira",
  "Erie",
  "Fargo",
  "Fresno",
  "Galena",
  "Greenville",
  "Hartford",
  "Helena",
  "Irving",
  "Ithaca",
  "Jackson",
  "Juneau",
  "Kalamazoo",
  "Kenmore",
  "Laredo",
  "Lincoln",
  "Mesa",
  "Nashua",
  "Ogden",
  "Peoria",
  "Quincy",
  "Reno",
  "Salem",
  "Toledo",
  "Utica",
  "Ventura",
  "Waco",
  "Yakima",
];
const CLASSIC_NICKS_16 = [
  "Anchors",
  "Badgers",
  "Bears",
  "Bison",
  "Chargers",
  "Comets",
  "Cubs",
  "Drifters",
  "Eagles",
  "Falcons",
  "Foxes",
  "Grizzlies",
  "Gulls",
  "Hawks",
  "Herons",
  "Hounds",
  "Islanders",
  "Jaguars",
  "Kings",
  "Knights",
  "Krakens",
  "Larks",
  "Lions",
  "Lynx",
  "Marlins",
  "Moose",
  "Otters",
  "Owls",
  "Pilots",
  "Ravens",
  "Rockets",
  "Stags",
  "Suns",
  "Tigers",
  "Vipers",
  "Wolves",
];
const SCIFI_CITIES_16 = [
  "Altair",
  "Andromeda",
  "Axiom",
  "Ceres",
  "Europa",
  "Kepler",
  "Nebula",
  "Nova",
  "Orion",
  "Pulsar",
  "Quasar",
  "Rigel",
  "Sirius",
  "Solaris",
  "Tethys",
  "Titan",
  "Umbra",
  "Vega",
  "Vortex",
  "Warpgate",
  "Xenon",
  "Ymir",
  "Zenith",
  "Zephyr",
];
const SCIFI_NICKS_16 = [
  "Androids",
  "Blasters",
  "Cannons",
  "Comets",
  "Destroyers",
  "Drones",
  "Enforcers",
  "Freezers",
  "Guardians",
  "Hunters",
  "Invaders",
  "Ionics",
  "Javelins",
  "Kryptons",
  "Lasers",
  "Novas",
  "Orbiters",
  "Phantoms",
  "Pilots",
  "Rangers",
  "Sentinels",
  "Voyagers",
  "Wardens",
];
const WHIMSICAL_CITIES_16 = [
  "Avocado",
  "Banana",
  "Biscuit",
  "Brownie",
  "Caramel",
  "Cocoa",
  "Cupcake",
  "Donut",
  "Dumpling",
  "Eclair",
  "Fritter",
  "Granola",
  "Gumbo",
  "Honeydew",
  "Icing",
  "Jellybean",
  "Kiwi",
  "Lemon",
  "Muffin",
  "Noodle",
  "Pickle",
  "Pretzel",
  "Taco",
  "Waffle",
];
const WHIMSICAL_NICKS_16 = [
  "Bouncers",
  "Bumblers",
  "Clowns",
  "Doodlers",
  "Fumblers",
  "Gigglers",
  "Hoppers",
  "Jigglers",
  "Jugglers",
  "Kickers",
  "Launchers",
  "Lurkers",
  "Nibblers",
  "Paddlers",
  "Scooters",
  "Stompers",
  "Twirlers",
  "Whistlers",
  "Wigglers",
  "Wobblers",
  "Zoomers",
];

interface WordLists {
  cities: string[];
  nicknames: string[];
}

type Words = Record<Exclude<AutogenTheme, "mix">, WordLists>;

const WORDS_8: Words = {
  classic: { cities: CLASSIC_CITIES, nicknames: CLASSIC_NICKS },
  scifi: { cities: SCIFI_CITIES, nicknames: SCIFI_NICKS },
  whimsical: { cities: WHIMSICAL_CITIES, nicknames: WHIMSICAL_NICKS },
};
const WORDS_16: Words = {
  classic: { cities: CLASSIC_CITIES_16, nicknames: CLASSIC_NICKS_16 },
  scifi: { cities: SCIFI_CITIES_16, nicknames: SCIFI_NICKS_16 },
  whimsical: { cities: WHIMSICAL_CITIES_16, nicknames: WHIMSICAL_NICKS_16 },
};
const WORDS: Record<AutogenVersion, Words> = { 3: WORDS_8, 4: WORDS_16, 5: WORDS_8, 6: WORDS_16 };

const LINEUP_POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
/** Somebody for every part of the field: behind the plate, up the middle, in the outfield and at a corner. */
const BENCH_POSITIONS = ["C", "SS", "CF", "1B"];
/** What versions 3 and 4 wrote, which no team editor offers. */
const OLD_BENCH_POSITIONS = ["C", "IF", "OF"];

function pick<T>(rng: () => number, items: T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function seededRng(masterSeed: string, autogenSubSeed: string): () => number {
  return seededRandom(parseInt(fnv1a(`${masterSeed}:autogen:${autogenSubSeed}`), 16) >>> 0);
}

function resolveTheme(rng: () => number, theme: AutogenTheme): Exclude<AutogenTheme, "mix"> {
  if (theme !== "mix") return theme;
  return pick(rng, ["classic", "scifi", "whimsical"] as const);
}

function teamStrength(rng: () => number, parity: AutogenParity): number {
  const spread = parity === "balanced" ? 0.05 : parity === "mixed" ? 0.15 : 0.3;
  return 1 + (rng() * 2 - 1) * spread;
}

function boundedStat(value: number): number {
  return Math.max(25, Math.min(80, Math.round(value)));
}

function batterStats(rng: () => number, strength: number, position: string) {
  const defenseBias = position === "C" || position === "SS" || position === "CF" ? -4 : 0;
  const powerBias =
    position === "1B" || position === "LF" || position === "RF" || position === "DH" ? 5 : 0;
  const contact = boundedStat((48 + rng() * 12 + defenseBias) * strength);
  const power = boundedStat((42 + rng() * 14 + powerBias) * strength);
  const speed = boundedStat((38 + rng() * 14 + (position === "CF" ? 6 : 0)) * strength);
  const total = contact + power + speed;
  if (total <= 150) return { contact, power, speed, stamina: boundedStat(55 + rng() * 25) };
  const scale = 150 / total;
  return {
    contact: Math.floor(contact * scale),
    power: Math.floor(power * scale),
    speed: Math.floor(speed * scale),
    stamina: boundedStat(55 + rng() * 25),
  };
}

function pitcherStats(rng: () => number, strength: number, role: "SP" | "RP") {
  const staminaBase = role === "SP" ? 72 : 48;
  const velocity = boundedStat((48 + rng() * 16 + (role === "RP" ? 4 : 0)) * strength);
  const control = boundedStat((46 + rng() * 16) * strength);
  const movement = boundedStat((44 + rng() * 16) * strength);
  const total = velocity + control + movement;
  if (total <= 160)
    return { velocity, control, movement, stamina: boundedStat(staminaBase + rng() * 18) };
  const scale = 160 / total;
  return {
    velocity: Math.floor(velocity * scale),
    control: Math.floor(control * scale),
    movement: Math.floor(movement * scale),
    stamina: boundedStat(staminaBase + rng() * 18),
  };
}

function handedness(rng: () => number, pitcher: boolean): "R" | "L" | "S" {
  const roll = rng();
  if (pitcher) return roll < 0.3 ? "L" : "R";
  if (roll < 0.1) return "S";
  return roll < 0.35 ? "L" : "R";
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

type TeamNamer = (words: WordLists, teamIndex: number) => { city: string; nickname: string };

/** For 8 teams: tries a few times for unused words, then puts a number behind a used one. */
function firstNamer(rng: () => number): TeamNamer {
  // Separate sets prevent any city or nickname word from appearing twice,
  // which eliminates both repeated prefixes (e.g. "Noodle Zoomers" + "Noodle
  // Nibblers") and the doubled display name bug ("Cupcake Cupcake Launchers").
  const usedCities = new Set<string>();
  const usedNicknames = new Set<string>();

  return ({ cities, nicknames }, teamIndex) => {
    // Pick a unique city — retry until an unused one is found.
    let city = pick(rng, cities);
    let cityAttempts = 0;
    while (usedCities.has(city) && cityAttempts < cities.length) {
      city = pick(rng, cities);
      cityAttempts++;
    }
    // Fallback: all cities exhausted (count > pool size) — append index.
    if (usedCities.has(city)) city = `${city} ${teamIndex + 1}`;
    usedCities.add(city);

    // Pick a unique nickname — retry until an unused one is found.
    let nickname = pick(rng, nicknames);
    let nickAttempts = 0;
    while (usedNicknames.has(nickname) && nickAttempts < nicknames.length) {
      nickname = pick(rng, nicknames);
      nickAttempts++;
    }
    // Fallback: all nicknames exhausted — append index.
    if (usedNicknames.has(nickname)) nickname = `${nickname} ${teamIndex + 1}`;
    usedNicknames.add(nickname);
    return { city, nickname };
  };
}

const abbreviate = (nickname: string): string => nickname.slice(0, 3).toUpperCase();

/** For 16 teams: no city, nickname or abbreviation twice, and no "Nova Novas". */
function uniqueNamer(rng: () => number): TeamNamer {
  const usedCities = new Set<string>();
  const usedAbbreviations = new Set<string>();

  const pickUnused = (words: string[], isFree: (word: string) => boolean): string => {
    const free = words.filter(isFree);
    if (free.length === 0) throw new Error("There are not enough names for this many teams");
    return pick(rng, free);
  };

  return ({ cities, nicknames }) => {
    const city = pickUnused(cities, (word) => !usedCities.has(word));
    const nickname = pickUnused(
      nicknames,
      (word) => !usedAbbreviations.has(abbreviate(word)) && abbreviate(word) !== abbreviate(city),
    );
    usedCities.add(city);
    usedAbbreviations.add(abbreviate(nickname));
    return { city, nickname };
  };
}

export function generateLeagueTeams(options: GenerateLeagueTeamsOptions): GeneratedLeagueTeam[] {
  const { count, theme, parity, masterSeed, autogenSubSeed, rosterMinimums, version = 3 } = options;
  if (!Number.isInteger(count) || count < 1) throw new Error("count must be a positive integer");
  if (
    rosterMinimums.lineup < 9 ||
    rosterMinimums.bench < 3 ||
    rosterMinimums.startingPitchers < 5 ||
    rosterMinimums.reliefPitchers < 3
  ) {
    throw new Error("rosterMinimums must meet v1 minimums: lineup 9, bench 3, 5 SP, 3 RP");
  }
  const rng = seededRng(masterSeed, autogenSubSeed);
  const baseSeed = `${masterSeed}:autogen:${autogenSubSeed}`;
  const teamId =
    options.idFactory?.teamId ??
    ((index?: number) => `ct_auto_${fnv1a(`${baseSeed}:team:${index ?? 0}`)}`);
  const playerId =
    options.idFactory?.playerId ??
    ((index?: number) => `p_auto_${fnv1a(`${baseSeed}:player:${index ?? 0}`)}`);
  const playerNamer = createPlayerNamer(baseSeed);
  let playerIndex = 0;
  const nextPlayerId = () => playerId(playerIndex++);

  const benchPositions = version < 5 ? OLD_BENCH_POSITIONS : BENCH_POSITIONS;
  const pickTeamName = WORDS[version] === WORDS_8 ? firstNamer(rng) : uniqueNamer(rng);

  return Array.from({ length: count }, (_, teamIndex) => {
    const actualTheme = resolveTheme(rng, theme);
    const { city, nickname } = pickTeamName(WORDS[version][actualTheme], teamIndex);

    // `name` stores only the nickname so that SeasonHomePage, SeasonTeamPage,
    // and other presentation-layer components can reconstruct the full display
    // name as "${city} ${name}" — matching how user-created custom teams store
    // their data (city and name separately).
    const name = nickname;

    const strength = teamStrength(rng, parity);
    const nextName = playerNamer.startTeam();
    const lineup = Array.from({ length: rosterMinimums.lineup }, (_, i) => {
      const position = LINEUP_POSITIONS[i % LINEUP_POSITIONS.length];
      return {
        id: nextPlayerId(),
        role: "batter" as const,
        name: nextName(),
        position,
        handedness: handedness(rng, false),
        batting: batterStats(rng, strength, position),
      };
    });
    const bench = Array.from({ length: rosterMinimums.bench }, (_, i) => {
      const position = benchPositions[i % benchPositions.length];
      return {
        id: nextPlayerId(),
        role: "batter" as const,
        name: nextName(),
        position,
        handedness: handedness(rng, false),
        isBenchEligible: true,
        batting: batterStats(rng, strength * 0.95, position),
      };
    });
    const pitchers = [
      ...Array.from({ length: rosterMinimums.startingPitchers }, () => ({
        id: nextPlayerId(),
        role: "pitcher" as const,
        name: nextName(),
        position: "P",
        handedness: handedness(rng, true),
        isPitcherEligible: true,
        pitchingRole: "SP" as const,
        pitching: pitcherStats(rng, strength, "SP"),
      })),
      ...Array.from({ length: rosterMinimums.reliefPitchers }, () => ({
        id: nextPlayerId(),
        role: "pitcher" as const,
        name: nextName(),
        position: "P",
        handedness: handedness(rng, true),
        isPitcherEligible: true,
        pitchingRole: "RP" as const,
        pitching: pitcherStats(rng, strength, "RP"),
      })),
    ];

    const roster = buildRoster({ lineup, bench, pitchers }, { newPlayerId: nextPlayerId });
    const abbreviation = abbreviate(name);
    return {
      id: teamId(teamIndex),
      name,
      abbreviation,
      city,
      nickname,
      slug: slugify(name),
      roster,
      metadata: { tags: ["autogen"] },
      statsProfile: parity,
      autogen: {
        version,
        theme,
        parity,
        baseSeed,
      },
    };
  });
}
