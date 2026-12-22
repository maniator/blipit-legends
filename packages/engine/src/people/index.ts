import type {
  Hand,
  ManagerSettings,
  Player,
  PlayerId,
  Ratings,
  Setup,
  Side,
  TeamNow,
  TeamSheet,
} from "../contract";
import { clamp } from "../math";

export const FIELD_SPOTS = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"] as const;
export const isOutfield = (spot: string): boolean =>
  spot === "LF" || spot === "CF" || spot === "RF";

export const playerOf = (setup: Setup, side: Side, id: PlayerId): Player => {
  const player = setup.teams[side].players[id];
  if (!player) throw new Error(`No player ${id} on side ${side}`);
  return player;
};

/** Switch hitters bat from the side that faces the pitcher's throwing hand. */
export const batSide = (batter: Player, pitcher: Player): Hand =>
  batter.bats === "S" ? (pitcher.throws === "R" ? "L" : "R") : batter.bats;

const tired = (player: Player): number => 1 - clamp(player.condition ?? 1, 0, 1);

/**
 * Ratings at the plate. A hitter who starts the day worn out is about 5% worse. From the fourth
 * turn at bat or so on, each one costs a little more, by the numbers that Manager Mode shows.
 */
export const battingRatings = (player: Player, turns = 0): Ratings => {
  const { contact, power, stamina } = player.ratings;
  const fresh = 3 + Math.sign(stamina) * Math.round(Math.abs(stamina) / 10);
  const long = Math.min(8, Math.max(0, turns - fresh));
  const lost = 4 * tired(player);
  if (lost === 0 && long === 0) return player.ratings;
  return {
    ...player.ratings,
    contact: contact - lost - Math.round(long * 1.26),
    power: power - lost - Math.round(long * 0.72),
  };
};
/** What a pitcher starts the day with, 1 when rested. At worst 12% is missing. */
export const pitcherShape = (player: Player): number => 1 - 0.12 * tired(player);

/** Metres a second at full speed. A rating of 20 is about 0.3 seconds quicker to first. */
export const runSpeed = (player: Player): number =>
  8.2 * (1 + clamp(player.ratings.speed, -20, 20) * 0.004);
export const fieldSpeed = (player: Player): number =>
  6.5 * (1 + clamp(player.ratings.speed, -20, 20) * 0.004);
export const armSpeed = (player: Player, spot: string): number =>
  (isOutfield(spot) ? 36 : 34) * (1 + clamp(player.ratings.fielding, -20, 20) * 0.003);

/** Seconds a fielder needs to get the ball out of the glove and away. */
export const releaseTime = (spot: string): number => (isOutfield(spot) ? 0.95 : 0.76);

const RATINGS = [
  "contact",
  "power",
  "speed",
  "stamina",
  "velocity",
  "control",
  "movement",
  "fielding",
] as const;

/** Says what is wrong with a team sheet, or null when it can play. */
export const sheetProblem = (sheet: TeamSheet): string | null => {
  const ids = sheet.lineup.map((entry) => entry.id);
  if (ids.length !== 9) return "A lineup needs nine batters";
  if (new Set(ids).size !== ids.length) return "A player bats twice";
  const everyone = [...new Set([...ids, sheet.startingPitcher]), ...sheet.bench, ...sheet.bullpen];
  if (new Set(everyone).size !== everyone.length) return "A player is listed twice";
  const unknown = everyone.find((id) => sheet.players[id]?.id !== id);
  if (unknown !== undefined) return `Unknown player ${unknown}`;
  const unrated = everyone.find(
    (id) => !RATINGS.every((name) => Number.isFinite(sheet.players[id]!.ratings?.[name])),
  );
  if (unrated !== undefined) return `${unrated} has no proper ratings`;
  const pitcher = sheet.lineup.find((entry) => entry.spot === "P");
  if (pitcher && pitcher.id !== sheet.startingPitcher) return "Two starting pitchers";
  const his = sheet.lineup.find((entry) => entry.id === sheet.startingPitcher);
  if (his && his.spot !== "P" && his.spot !== "DH") return "The pitcher plays two spots";
  const spots = new Set(sheet.lineup.map((entry) => entry.spot));
  const missing = FIELD_SPOTS.find((spot) => spot !== "P" && !spots.has(spot));
  if (missing) return `Nobody plays ${missing}`;
  if (spots.size !== ids.length) return "Two players at one spot";
  return null;
};

/** The same starting values as today's Manager Mode. The shift is off, as in the majors. */
export const DEFAULT_SETTINGS: ManagerSettings = {
  steal: true,
  bunt: true,
  intentionalWalk: true,
  pinchHitter: true,
  shift: false,
  stealAt: 0.72,
  computerStealAt: 0.67,
  quickHook: 0.5,
};

export const startingTeam = (sheet: TeamSheet): TeamNow => {
  const at = (spot: string) => sheet.lineup.find((entry) => entry.spot === spot)!.id;
  return {
    batting: sheet.lineup.map((entry) => entry.id),
    up: 0,
    fielders: {
      P: sheet.startingPitcher,
      C: at("C"),
      "1B": at("1B"),
      "2B": at("2B"),
      "3B": at("3B"),
      SS: at("SS"),
      LF: at("LF"),
      CF: at("CF"),
      RF: at("RF"),
    },
    bench: [...sheet.bench],
    bullpen: [...sheet.bullpen],
    used: [],
    pitches: 0,
    battersFaced: 0,
    allowed: 0,
    turns: {},
    strategy: "balanced",
    shift: false,
    settings: { ...DEFAULT_SETTINGS },
  };
};
