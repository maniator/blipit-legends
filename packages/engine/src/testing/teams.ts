import type { Hand, Player, Ratings, Setup, TeamSheet } from "../contract";
import { draw } from "../random";

const SPOTS = ["CF", "2B", "DH", "1B", "LF", "3B", "RF", "SS", "C"] as const;
const AVERAGE: Ratings = {
  contact: 0,
  power: 0,
  speed: 0,
  stamina: 0,
  velocity: 0,
  control: 0,
  movement: 0,
  fielding: 0,
};

/** Ratings for one player. `roll` gives a number from 0 up to 1 for each name it is asked. */
type Rate = (roll: (name: string) => number) => Ratings;

const spreadBy =
  (spread: number): Rate =>
  (roll) => {
    const ratings = { ...AVERAGE };
    for (const name of Object.keys(ratings) as (keyof Ratings)[])
      ratings[name] = Math.round(roll(name) * 2 * spread) - spread;
    return ratings;
  };

/** What the teams that the app makes and ships average, in the team editor's numbers from 0 to 100. */
const HITTING = 50;
const SPEED = 45;
const PITCHING = 53;
const fromEditor = (stat: number, average: number): number => (stat - average) / 3;

/** Three stats that share a budget above a floor, as the app's team generator makes them. */
const shareOut = (
  floor: number,
  budget: number,
  average: number,
  roll: (name: string) => number,
): number[] => {
  const weights = [0, 1, 2].map((i) => roll(`a${i}`) + roll(`b${i}`));
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => fromEditor(floor + (budget * weight) / all, average));
};
const near =
  (average: number) =>
  (middle: number, roll: number): number =>
    fromEditor(middle + (roll - 0.5) * 16, average);
const hits = near(HITTING);
const runs = near(SPEED);
const pitches = near(PITCHING);

/**
 * The kinds of teams the app has. Starter teams come with it, generated ones share a budget of
 * 150 points a hitter and 160 a pitcher, and strong ones are what an older or edited team can be.
 */
export const TEAM_KINDS: Record<"starter" | "generated" | "strong", Rate> = {
  starter: (roll) => ({
    contact: hits(53, roll("contact")),
    power: hits(57, roll("power")),
    speed: runs(41, roll("speed")),
    stamina: 0,
    velocity: pitches(57, roll("velocity")),
    control: pitches(55, roll("control")),
    movement: pitches(48, roll("movement")),
    fielding: 0,
  }),
  generated: (roll) => {
    const [contact, power, speed] = shareOut(20, 90, HITTING, (name) => roll(`hit${name}`));
    const [velocity, control, movement] = shareOut(25, 85, PITCHING, (name) =>
      roll(`pitch${name}`),
    );
    return {
      ...{ contact: contact!, power: power!, speed: speed! },
      ...{ velocity: velocity!, control: control!, movement: movement! },
      stamina: 0,
      fielding: 0,
    };
  },
  strong: (roll) => ({
    contact: hits(75, roll("contact")),
    power: hits(75, roll("power")),
    speed: runs(70, roll("speed")),
    stamina: 5,
    velocity: pitches(75, roll("velocity")),
    control: pitches(75, roll("control")),
    movement: pitches(75, roll("movement")),
    fielding: 5,
  }),
};

/** A made-up team. Everyone is average unless `spread` gives them ratings of their own. */
export const testTeam = (id: string, spread: number | Rate = 0, seed = 1): TeamSheet => {
  const rate = typeof spread === "number" ? spreadBy(spread) : spread;
  const players: Record<string, Player> = {};
  const add = (name: string, bats: Hand | "S", throws: Hand): string => {
    // Somebody else for every seed: who a pitcher is decides what he throws.
    const key = `${id}-${name}-${seed}`;
    const ratings = rate((part) => draw(seed, [`${id}-${name}`, part]));
    players[key] = { id: key, name: key, bats, throws, ratings };
    return key;
  };
  const lineup = SPOTS.map((spot, i) => ({ id: add(spot, i % 3 === 1 ? "L" : "R", "R"), spot }));
  const startingPitcher = add("SP", "R", id.length % 2 === 0 ? "L" : "R");
  const bench = ["B1", "B2", "B3", "B4"].map((name, i) => add(name, i % 2 ? "L" : "R", "R"));
  const bullpen = ["R1", "R2", "R3", "R4", "R5", "R6"].map((name, i) =>
    add(name, "R", i % 3 === 0 ? "L" : "R"),
  );
  return { id, name: id, players, lineup, startingPitcher, bench, bullpen };
};

export const testSetup = (
  seed: number,
  options: { spread?: number | Rate; tracks?: boolean } = {},
): Setup => ({
  gameId: `test-${seed}`,
  seed,
  teams: [testTeam("away", options.spread, seed), testTeam("home", options.spread, seed + 1)],
  rules: { innings: 9, extraInningRunner: true },
  tracks: options.tracks ?? false,
});
