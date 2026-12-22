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

/** A made-up team. Everyone is average unless `spread` gives them ratings of their own. */
export const testTeam = (id: string, spread = 0, seed = 1): TeamSheet => {
  const players: Record<string, Player> = {};
  const add = (name: string, bats: Hand | "S", throws: Hand): string => {
    const key = `${id}-${name}`;
    const ratings = { ...AVERAGE };
    for (const rating of Object.keys(ratings) as (keyof Ratings)[])
      ratings[rating] = Math.round(draw(seed, [key, rating]) * 2 * spread) - spread;
    players[key] = { id: key, name, bats, throws, ratings };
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
  options: { spread?: number; tracks?: boolean } = {},
): Setup => ({
  gameId: `test-${seed}`,
  seed,
  teams: [testTeam("away", options.spread, seed), testTeam("home", options.spread, seed + 1)],
  rules: { innings: 9, extraInningRunner: true },
  tracks: options.tracks ?? false,
});
