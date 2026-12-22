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

/**
 * All invented. No generated player and no umpire has one of these surnames, and every surname
 * fits on a shirt. A team finds its staff by position in this list, so adding, removing or moving
 * a name changes who works for existing teams.
 */
export const STAFF_NAMES: readonly string[] = [
  "Walt Abernathy",
  "Hank Aldrich",
  "Ruben Arce",
  "Dale Barlow",
  "Mitch Beckett",
  "Efrain Bonilla",
  "Gil Bremmer",
  "Duane Buckner",
  "Ernie Calloway",
  "Ramon Cardenas",
  "Skip Conklin",
  "Artie Costello",
  "Lon Dawkins",
  "Vic DeLuca",
  "Roy Dempsey",
  "Tito Escobar",
  "Buddy Farrell",
  "Cal Fenwick",
  "Nestor Galvan",
  "Russ Gentry",
  "Chet Haskell",
  "Kenji Hayashi",
  "Doug Holloway",
  "Wendell Hubbard",
  "Ozzie Ibarra",
  "Merle Jessup",
  "Curt Kessler",
  "Ted Kowalski",
  "Red Langley",
  "Hugo Leiva",
  "Clyde Mercer",
  "Benny Montoya",
  "Earl Norwood",
  "Paulie Novak",
  "Mel Ogilvie",
  "Chuck Paxton",
  "Rico Quintero",
  "Lyle Radford",
  "Moe Sandoval",
  "Hal Sheridan",
  "Gordy Swenson",
  "Jun Takeda",
  "Al Tolliver",
  "Beto Urrutia",
  "Norm Vickers",
  "Dutch Weller",
  "Tommy Yates",
  "Sal Zimmer",
];

/** Above every number that players draw. */
const LOWEST = 70;
const HIGHEST = 99;

export const surnameOf = (name: string): string => name.trim().split(/\s+/).pop() ?? "";

interface Players {
  /** Full names or surnames, in any case. */
  names: Iterable<string>;
  numbers: Iterable<number>;
}

/** The first one still free, from a place that depends only on the key, going round the list. */
const pick = <T>(key: string, from: readonly T[], isFree: (one: T) => boolean): T => {
  const start = Math.floor(seededRandom(parseInt(fnv1a(key), 16))() * from.length);
  const inTurn = [...from.slice(start), ...from.slice(0, start)];
  return inTurn.find(isFree) ?? inTurn[0];
};

/**
 * A team's manager and coaches. They come from the team's id, so they stay from game to game and
 * nothing has to be saved. Nobody shares a surname or a number with a player or with each other.
 */
export const teamStaff = (teamId: string, players: Players): Record<StaffRole, StaffMember> => {
  const surnames = new Set([...players.names].map((name) => surnameOf(name).toLowerCase()));
  const numbers = new Set(players.numbers);
  const range = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => LOWEST + i);
  const staff = STAFF_ROLES.map((role): [StaffRole, StaffMember] => {
    const name = pick(
      `${role}:name:${teamId}`,
      STAFF_NAMES,
      (one) => !surnames.has(surnameOf(one).toLowerCase()),
    );
    const number = pick(`${role}:number:${teamId}`, range, (one) => !numbers.has(one));
    surnames.add(surnameOf(name).toLowerCase());
    numbers.add(number);
    return [role, { name, number }];
  });
  return Object.fromEntries(staff) as Record<StaffRole, StaffMember>;
};
