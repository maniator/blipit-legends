import type { Hand, Player, PlayerId, Side, Situation, Strategy } from "../contract";
import { batSide, pitcherShape, tired } from "../people";

/*
 * When a manager is asked, and what the computer answers. The computer does each thing about as
 * often as managers did in the 2026 season, and in the same innings and situations; what was
 * counted is in docs/decisions.md. A person is asked in moments of their own, more often and mostly late in a close game.
 * The computer goes by rules alone. It rolls no dice, so the same situation always gets the same
 * decision, and `ManagerSettings` is the only thing that makes one manager differ from another.
 */

const lead = (now: Situation, side: Side): number =>
  now.score[side] - now.score[side === 0 ? 1 : 0];

export const wantsStealAsked = (now: Situation): { from: 1 | 2 } | null => {
  if (now.bases[0] && !now.bases[1]) return { from: 1 };
  // With two out a hit scores the runner from second anyway.
  if (now.outs < 2 && now.bases[1] && !now.bases[2]) return { from: 2 };
  return null;
};
export const wantsBuntAsked = (now: Situation): boolean => {
  const ahead = lead(now, now.batting);
  return (
    now.inning >= 6 &&
    Math.abs(ahead) <= 2 &&
    now.balls <= 1 &&
    now.strikes <= 1 &&
    ((now.outs === 0 && (now.bases[0] !== null || now.bases[1] !== null)) ||
      (now.outs === 1 && now.bases[1] !== null))
  );
};
/** Does the computer think of a bunt: nobody out, somebody to move over, a game within reach. */
export const isBuntSpot = (now: Situation): boolean => {
  const ahead = lead(now, now.batting);
  const [first, second, third] = now.bases;
  return (
    now.inning >= 2 &&
    now.outs === 0 &&
    now.balls <= 1 &&
    now.strikes <= 1 &&
    !third &&
    (first !== null || second !== null) &&
    ahead >= -1 &&
    ahead <= 2
  );
};
/** First base is open and somebody can score on a single. */
const isWalkSpot = ({ outs, bases }: Situation): boolean =>
  outs > 0 && !bases[0] && (bases[1] !== null || bases[2] !== null);
export const wantsWalkAsked = (now: Situation): boolean =>
  now.inning >= 7 && isWalkSpot(now) && Math.abs(lead(now, now.batting)) <= 2;
/** Does the computer think of a walk: never one that puts on the run that ties or wins. */
export const isTimeForAWalk = (now: Situation): boolean => {
  const ahead = lead(now, now.batting);
  return now.inning >= 6 && isWalkSpot(now) && ahead >= 0 && ahead <= 4;
};
export const wantsPinchHitterAsked = (now: Situation): boolean =>
  now.inning >= 7 &&
  now.outs < 2 &&
  now.balls === 0 &&
  now.strikes === 0 &&
  (now.bases[1] !== null || now.bases[2] !== null);

/** How good a bat is against this pitcher, for ranking the bench. */
export const batValue = (player: Player, throws: Hand, pitcher: Player): number =>
  player.ratings.contact +
  player.ratings.power * 0.8 +
  (batSide(player, pitcher) === throws ? -2 : 2);

/** How much better a bat is than another against this pitcher. The opposite hand is worth 4. */
const betterBy = (one: Player, other: Player, pitcher: Player): number =>
  batValue(one, pitcher.throws, pitcher) - batValue(other, pitcher.throws, pitcher);

/** Worse than the rest of the lineup against this pitcher. */
export const isLightBat = (batter: Player, lineup: readonly Player[], pitcher: Player): boolean => {
  const value = (player: Player) => batValue(player, pitcher.throws, pitcher);
  const average = lineup.reduce((sum, player) => sum + value(player), 0) / lineup.length;
  return value(batter) < average;
};

/** Is this one of the `count` worst bats of the lineup against this pitcher? */
const isAmongWorst = (
  batter: Player,
  lineup: readonly Player[],
  pitcher: Player,
  count: number,
): boolean => {
  const value = batValue(batter, pitcher.throws, pitcher);
  return lineup.filter((other) => batValue(other, pitcher.throws, pitcher) < value).length < count;
};

/** Best bat first. */
export const rankBench = (bench: readonly Player[], pitcher: Player): PlayerId[] =>
  [...bench]
    .map((player, i) => ({ player, i, value: batValue(player, pitcher.throws, pitcher) }))
    .sort((a, b) => b.value - a.value || a.i - b.i)
    .map(({ player }) => player.id);

/** What a steal needs on top of the least, by outs. With nobody out there is most to lose. */
const EXTRA = [0.03, 0.005, 0] as const;
/** The same by how many of the lineup are quicker. Steals are the work of a few, as in the majors. */
const BY_RANK = [0, 0, 0.05] as const;
const TOO_SLOW = 0.14;
/**
 * Chance a steal needs before the computer sends the runner. Only in a close game and with a light
 * bat up: with a good one there is more to lose.
 */
export const stealNeeds = (
  now: Situation,
  least: number,
  { lightBat, quicker }: { lightBat: boolean; quicker: number },
): number => {
  const ahead = lead(now, now.batting);
  // Nobody runs in a game that is already decided, or with the middle of an inning at stake.
  if (!lightBat || ahead <= -4 || ahead >= 6) return 1;
  // Late and two behind, the runner's own run doesn't matter enough.
  if (now.inning >= 8 && ahead <= -2) return 1;
  return (
    least +
    (EXTRA[now.outs as 0 | 1 | 2] ?? 0) +
    (BY_RANK[quicker] ?? TOO_SLOW) +
    (ahead < -1 ? 0.06 : 0)
  );
};

/** How far above what is needed a chance must be to run on the first pitch. */
const FIRST_PITCH = 0.06;
/**
 * Is this the pitch to run on? Only a chance well above what is needed is taken on the first one,
 * when everybody looks for it. Otherwise the runner waits a pitch or more, and never goes when
 * the next ball would move them up for free.
 */
export const isPitchToRunOn = ({ balls, strikes }: Situation, toSpare: number): boolean =>
  balls < 3 && toSpare >= (balls + strikes === 0 ? FIRST_PITCH : 0);

/** One of the worst bats of the lineup gives himself up: the very worst until the seventh, the two worst from then on. */
export const buntBrain = (
  now: Situation,
  batter: Player,
  lineup: readonly Player[],
  pitcher: Player,
): "bunt" | "swingAway" => {
  return isAmongWorst(batter, lineup, pitcher, now.inning < 7 ? 1 : 2) ? "bunt" : "swingAway";
};

/** Is it late enough to spend somebody from the bench, and is the game still open? */
export const isTimeForTheBench = (now: Situation): boolean => {
  const ahead = lead(now, now.batting);
  return now.inning >= 7 && now.balls === 0 && now.strikes === 0 && ahead >= -5 && ahead <= 1;
};
/** Better by enough to spend a player on: the other hand is, unless the bat itself is far worse. */
export const isWorthABat = (on: Player, off: Player, pitcher: Player): boolean =>
  betterBy(on, off, pitcher) >= 3.2;

/** Put this batter on only when the next one is clearly easier to get out. */
export const walkBrain = (
  now: Situation,
  batter: Player,
  next: Player,
  pitcher: Player,
): "walk" | "pitch" => {
  // With one out it also sets up the double play, but it puts one more on for the big inning.
  return betterBy(batter, next, pitcher) >= (now.outs === 2 ? 4 : 5) ? "walk" : "pitch";
};

export const strategyBrain = (now: Situation, side: Side): Strategy => {
  const ahead = lead(now, side);
  if (now.inning >= 7) {
    if (ahead <= -2) return "power";
    if (ahead === -1) return "aggressive";
    if (now.outs === 2 && Math.abs(ahead) <= 2) return "aggressive";
  }
  return now.bases[1] || now.bases[2] ? "contact" : "balanced";
};

/** How good an arm is, against this batter. */
const armValue = (arm: Player, batter: Player): number => {
  const { velocity, control, movement } = arm.ratings;
  return velocity + control + movement + (batSide(batter, arm) === arm.throws ? 4 : 0);
};
/** Points of ability that a manager gives up to spare a pitcher with nothing left. */
const SPARED = 24;
/** The same, less what is missing after yesterday. */
const worthNow = (arm: Player, batter: Player): number =>
  armValue(arm, batter) - SPARED * tired(arm);
/** Points below the next best that the best arm counts for while he is held back for a lead. */
const HELD_BACK = 5;
const isSaveSpot = (now: Situation, side: Side, innings: number): boolean => {
  const ahead = lead(now, side);
  return now.inning >= innings && ahead >= 0 && ahead <= 3;
};

const spareArms = (arms: readonly Player[]) => arms.filter((arm) => !arm.startsSoon);

/**
 * The best arm holds a lead in the ninth, the next best a close game; the others take the rest.
 * Rest counts for every job, so of two equal arms the fresher one comes in. Whoever starts one
 * of the next games comes in last.
 */
export const pickReliever = (
  now: Situation,
  side: Side,
  arms: readonly Player[],
  batter: Player,
  innings: number,
): PlayerId => {
  const spare = spareArms(arms);
  const bullpen = spare.length > 0 ? spare : arms;
  const save = isSaveSpot(now, side, innings);
  const close = now.inning >= innings - 2 && Math.abs(lead(now, side)) <= 2;
  const [first, second] = bullpen.map((arm) => armValue(arm, batter)).sort((a, b) => b - a);
  const worth = (arm: Player): number => {
    const able = armValue(arm, batter);
    if (save) return worthNow(arm, batter);
    // The least of them takes a game that is not close, but no tired arm is spent on it.
    if (!close) return -able - SPARED * tired(arm);
    const isBest = able === first && second !== undefined && first > second;
    return worthNow(arm, batter) - (isBest ? first - second + HELD_BACK : 0);
  };
  const wanted = bullpen
    .map((arm, i) => ({ id: arm.id, i, worth: worth(arm) }))
    .sort((a, b) => b.worth - a.worth || (save || close ? a.i - b.i : b.i - a.i));
  return wanted[0]!.id;
};

/** Which reliever comes in now, or null to leave the pitcher in. Asked before each new batter. */
export const hookBrain = (
  now: Situation,
  side: Side,
  pitcher: Player,
  arms: readonly Player[],
  batter: Player,
  { starter, innings }: { starter: boolean; innings: number },
): PlayerId | null => {
  // Whoever starts one of the next games is not used up in relief.
  const bullpen = spareArms(arms);
  if (bullpen.length === 0) return null;
  const { pitches, allowed, settings } = now.teams[side];
  const sooner = settings.quickHook - 0.5;
  // Runs shorten a pitcher's day. With a shutout going late, he gets the chance to finish it.
  const gem = starter && allowed === 0;
  const going = gem && now.inning >= innings - 2 ? 18 : allowed <= 1 ? 8 : (3 - allowed) * 7;
  const planned = starter
    ? 88 + pitcher.ratings.stamina * 0.3 - sooner * 50 + going
    : 22 +
      pitcher.ratings.stamina * 0.3 -
      sooner * 20 -
      allowed * 7 +
      (bullpen.length === 1 ? 25 : 0);
  // One who came in tired doesn't last as long.
  const most = planned * pitcherShape(pitcher);
  const on = pickReliever(now, side, bullpen, batter, innings);
  const newInning = now.outs === 0 && !now.bases[0] && !now.bases[2];
  if (newInning) {
    // Nobody starts an inning he won't finish, and a closer closes.
    if (pitches > 0 && pitches >= most * 0.88) return on;
    const closer = bullpen.find((arm) => arm.id === on)!;
    const better = worthNow(closer, batter) - worthNow(pitcher, batter) >= 6;
    return pitches > 0 && !gem && better && isSaveSpot(now, side, innings) ? on : null;
  }
  const trouble = Math.abs(lead(now, side)) <= 2 && now.bases.some(Boolean);
  return pitches >= (trouble ? most * 0.94 : most) ? on : null;
};
