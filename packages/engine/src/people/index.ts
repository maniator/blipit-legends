import type {
  FieldSpot,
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

export { type Arsenal, arsenalOf, kindsOf, PITCH_KINDS, type Weapon } from "./arsenal";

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

/** From 0, fresh, to 1. */
export const tired = (player: Player): number => 1 - clamp(player.condition ?? 1, 0, 1);

/** Turns at bat that stamina adds or takes away, at the same points as in Manager Mode's prompt. */
const staminaSteps = (size: number): number => (size < 1 ? 0 : size < 5 ? 1 : 2);

/**
 * Ratings at the plate. A hitter who starts the day worn out is about 5% worse. From the fourth
 * turn at bat or so on, each one costs a little more, by the numbers that Manager Mode shows.
 */
export const battingRatings = (player: Player, turns = 0): Ratings => {
  const { contact, power, stamina } = player.ratings;
  const fresh = 3 + Math.sign(stamina) * staminaSteps(Math.abs(stamina));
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

/**
 * Metres a second at full speed. A rating of 20 is about 0.25 seconds quicker to first. Below
 * average a point costs less than half: the slowest big leaguer is no statue, and many teams are built slow.
 */
export const runSpeed = ({ ratings }: Player): number => {
  const speed = clamp(ratings.speed, -20, 20);
  return 8.23 * (1 + (speed > 0 ? speed : speed * 0.4) * 0.005);
};
export const fieldSpeed = runSpeed;

/** Good gloves stand out more than poor ones, who are still professionals. */
const glove = ({ ratings: { fielding } }: Player): number =>
  fielding > 0 ? Math.min(fielding, 20) * 0.85 : Math.max(fielding, -20) * 0.62;

/** Until players have an arm rating of their own, the spot sets most of it. */
const ARM: Record<FieldSpot, number> = {
  P: 32.9,
  C: 35,
  "1B": 32.3,
  "2B": 32.9,
  "3B": 35,
  SS: 35.4,
  LF: 32.5,
  CF: 33.5,
  RF: 34.5,
};
export const armSpeed = (player: Player, spot: FieldSpot): number =>
  ARM[spot] * (1 + glove(player) * 0.003);

/**
 * Seconds a fielder needs to get the ball out of the glove and away. `quick` is for a ball that
 * was thrown to them, such as the pivot of a double play.
 */
export const releaseTime = (spot: FieldSpot, quick = false): number =>
  quick ? 0.6 : isOutfield(spot) ? 0.9 : spot === "C" ? 0.85 : 0.78;

/**
 * Seconds a fielder needs to stop and turn before throwing, after a run of so many metres.
 * Someone who has settled under a fly is already coming forward for the throw.
 */
export const turnTime = (spot: FieldSpot, ran: number, settled = false): number =>
  (settled ? 0.25 : 1) *
  (isOutfield(spot) ? clamp(ran / 18, 0, 1) * 1.15 : clamp(ran / 30, 0, 0.4));

/** Seconds before a fielder is moving the right way. */
export const firstStep = (player: Player, spot: FieldSpot): number => {
  // A pitcher has to finish the delivery first.
  const base = spot === "P" ? 0.8 : spot === "C" ? 0.6 : isOutfield(spot) ? 0.42 : 0.18;
  return Math.max(0.05, base - glove(player) * 0.003);
};

/** How often each spot makes a mistake, against the average one. */
const RISK: Record<FieldSpot, number> = {
  P: 1.5,
  C: 1.5,
  "1B": 0.8,
  "2B": 0.85,
  "3B": 1.4,
  SS: 1.1,
  LF: 1.6,
  CF: 1.2,
  RF: 1.6,
};
/** Chance of a mistake with the glove and with the arm on an ordinary play. */
export const mistakes = (player: Player, spot: FieldSpot): { drop: number; wild: number } => {
  const share = RISK[spot] * Math.max(0.3, 1 - glove(player) * 0.0525);
  return { drop: 0.026 * share, wild: 0.024 * share };
};
/** How often a hard chance gets away, against an average fielder. */
export const hardMisses = (player: Player): number => clamp(1 - glove(player) * 0.014, 0.6, 1.4);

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
