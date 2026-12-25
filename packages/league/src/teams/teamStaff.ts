import { fnv1a, seededRandom } from "../base";

/** Everyone in uniform who doesn't play. The order decides who picks a name and number first. */
export const STAFF_ROLES = [
  "manager",
  "third_base_coach",
  "first_base_coach",
  "bench_coach",
  "pitching_coach",
  "hitting_coach",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffMember {
  name: string;
  number: number;
}

const FIRST_NAMES: readonly string[] = [
  "Walt",
  "Hank",
  "Ruben",
  "Dale",
  "Mitch",
  "Efrain",
  "Gil",
  "Duane",
  "Ernie",
  "Ramon",
  "Skip",
  "Artie",
  "Lon",
  "Vic",
  "Roy",
  "Tito",
  "Buddy",
  "Cal",
  "Nestor",
  "Russ",
  "Chet",
  "Kenji",
  "Doug",
  "Wendell",
  "Ozzie",
  "Merle",
  "Curt",
  "Ted",
  "Red",
  "Hugo",
  "Clyde",
  "Benny",
  "Earl",
  "Paulie",
  "Mel",
  "Chuck",
  "Rico",
  "Lyle",
  "Moe",
  "Hal",
  "Gordy",
  "Jun",
  "Al",
  "Beto",
  "Norm",
  "Dutch",
  "Tommy",
  "Sal",
];

/**
 * All invented. No generated player and no umpire has one of these surnames, and each fits on a
 * shirt. A team finds its staff by position in these lists, so adding, removing or moving a name
 * changes who works for existing teams.
 */
export const STAFF_SURNAMES: readonly string[] = [
  "Abernathy",
  "Aldrich",
  "Arce",
  "Barlow",
  "Beckett",
  "Bonilla",
  "Bremmer",
  "Buckner",
  "Calloway",
  "Cardenas",
  "Conklin",
  "Costello",
  "Dawkins",
  "DeLuca",
  "Dempsey",
  "Escobar",
  "Farrell",
  "Fenwick",
  "Galvan",
  "Gentry",
  "Haskell",
  "Hayashi",
  "Holloway",
  "Hubbard",
  "Ibarra",
  "Jessup",
  "Kessler",
  "Kowalski",
  "Langley",
  "Leiva",
  "Mercer",
  "Montoya",
  "Norwood",
  "Novak",
  "Ogilvie",
  "Paxton",
  "Quintero",
  "Radford",
  "Sandoval",
  "Sheridan",
  "Swenson",
  "Takeda",
  "Tolliver",
  "Urrutia",
  "Vickers",
  "Weller",
  "Yates",
  "Zimmer",
];

/** Above every number that players draw. */
const LOWEST = 70;
const HIGHEST = 99;

/** What goes on a shirt. Generated players can have a number after their name. */
const NOT_A_SURNAME = /^(jr|sr|ii|iii|iv|\d+)\.?$/i;
export const surnameOf = (name: string): string => {
  const words = name.trim().split(/\s+/);
  while (words.length > 1 && NOT_A_SURNAME.test(words[words.length - 1])) words.pop();
  return words[words.length - 1];
};

interface Players {
  /** Full names or surnames, in any case. */
  names: Iterable<string>;
  numbers: Iterable<number>;
}

/**
 * The first one still free, from a place that depends only on the key, going round the list. With
 * none left, two people share.
 */
const pick = <T>(key: string, from: readonly T[], isFree: (one: T) => boolean): T => {
  const start = Math.floor(seededRandom(parseInt(fnv1a(key), 16))() * from.length);
  const inTurn = [...from.slice(start), ...from.slice(0, start)];
  return inTurn.find(isFree) ?? inTurn[0];
};

/**
 * A team's manager and coaches. They come from the team's id, so they stay from game to game and
 * nothing has to be saved. Nobody shares a surname or a number with a player or with each other: a
 * coach gives way to a player who joins with the same one.
 */
export const teamStaff = (teamId: string, players: Players): Record<StaffRole, StaffMember> => {
  const surnames = new Set([...players.names].map((name) => surnameOf(name).toLowerCase()));
  const firstNames = new Set<string>();
  const numbers = new Set(players.numbers);
  const range = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => LOWEST + i);
  const staff = STAFF_ROLES.map((role): [StaffRole, StaffMember] => {
    const first = pick(`${role}:first:${teamId}`, FIRST_NAMES, (one) => !firstNames.has(one));
    const surname = pick(
      `${role}:name:${teamId}`,
      STAFF_SURNAMES,
      (one) => !surnames.has(one.toLowerCase()),
    );
    const number = pick(`${role}:number:${teamId}`, range, (one) => !numbers.has(one));
    firstNames.add(first);
    surnames.add(surname.toLowerCase());
    numbers.add(number);
    return [role, { name: `${first} ${surname}`, number }];
  });
  return Object.fromEntries(staff) as Record<StaffRole, StaffMember>;
};
