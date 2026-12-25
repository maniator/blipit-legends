import type { ManagerStyle, Player, PlayerId, Side, Situation } from "../contract";
import { clamp, exp } from "../math";
import { batSide, tired } from "../people";

/*
 * How the computer manages a team that has a `ManagerStyle`. Nothing here waits for a certain
 * inning: each choice weighs what the moment is worth against who would be left afterwards. It
 * rolls no dice, so the same situation always gets the same decision from the same manager.
 *
 * The numbers were set by comparing thousands of games with the major leagues, in
 * `testing/managing.ts`. `manager.ts` has what managers without a style go by.
 */

const other = (side: Side): Side => (side === 0 ? 1 : 0);
const lead = (now: Situation, side: Side): number => now.score[side] - now.score[other(side)];
/** Innings left, with the one being played. Extra innings are all the last one. */
const inningsLeft = (now: Situation, innings: number): number =>
  Math.max(1, innings - now.inning + 1);

export const AVERAGE_MANAGER: ManagerStyle = { hook: 0, steals: 0, bench: 0 };
const trait = (value: number): number => (Number.isFinite(value) ? clamp(value, -1, 1) : 0);

/**
 * How much one run changes who wins, against the first inning of a tied game, which is 1. About 3
 * in a tied ninth, and close to 0 once the game is decided.
 */
export const closeness = (now: Situation, innings: number): number => {
  // Two teams score with a variance of about 1.1 runs an inning each.
  const varies = 2.2 * inningsLeft(now, innings);
  const ahead = lead(now, 0);
  return exp((-ahead * ahead) / (2 * varies)) * Math.sqrt((2.2 * innings) / varies);
};

/** What a hitter's points of contact are worth together with the rest of his bat. */
const bat = ({ ratings }: Player): number => ratings.contact + ratings.power * 0.7;
/** What batting from the other side than the pitcher throws from is worth, in the same points. */
const OTHER_HAND = 9;
const batAgainst = (player: Player, pitcher: Player): number =>
  bat(player) + (batSide(player, pitcher) === pitcher.throws ? 0 : OTHER_HAND);
/** A player over a whole game: legs and glove count too. */
const allRound = (player: Player): number =>
  bat(player) + (player.ratings.speed + player.ratings.fielding) * 0.8;

/** Turns at bat that the spot of the player who leaves will come up for after this one. */
const turnsLeft = (now: Situation, innings: number): number =>
  Math.max(0, ((inningsLeft(now, innings) - 1) * 4.2) / 9);

export interface Bench {
  /** Everyone who is still on it. */
  bench: readonly Player[];
  innings: number;
  style: ManagerStyle;
}

/** Points that a manager wants for giving up one of his last few players this early. */
const spared = (now: Situation, { bench, innings, style }: Bench): number =>
  (2 * (inningsLeft(now, innings) - 1)) / Math.max(1, bench.length) - 1.2 * trait(style.bench);

/**
 * Who bats for the batter who is up, or null. Mostly for the other hand against a reliever, and
 * more readily by a team that needs runs than by one that has to keep its gloves in.
 */
export const pinchHitterBrain = (
  now: Situation,
  batter: Player,
  pitcher: Player,
  { starter, ...team }: Bench & { starter: boolean },
): PlayerId | null => {
  const ahead = lead(now, now.batting);
  const needsRuns = ahead > 0 ? Math.max(0.6, 0.95 - ahead * 0.06) : ahead < -4 ? 0.9 : 1;
  const onSecond = now.bases[1] !== null || now.bases[2] !== null;
  const later = turnsLeft(now, team.innings);
  let best: { id: PlayerId; worth: number } | null = null;
  for (const player of team.bench) {
    const gains = batAgainst(player, pitcher) - batAgainst(batter, pitcher);
    const loses = Math.max(0, allRound(batter) - allRound(player)) * later * 0.5;
    const worth = gains * needsRuns * (onSecond ? 1.1 : 1) - loses;
    if (!best || worth > best.worth) best = { id: player.id, worth };
  }
  // The starter is on his way out, and then the other hand may be wanted against his reliever.
  const wants = 8.4 + spared(now, team) + (starter ? 8 : 0);
  return best && best.worth >= wants ? best.id : null;
};

/** How much a single run is worth going for, by how far ahead a team is. */
const ONE_RUN: Record<number, number> = { [-2]: 0.45, [-1]: 1, 0: 0.85, 1: 0.55, 2: 0.4, 3: 0.3 };

export interface Swap {
  out: PlayerId;
  on: PlayerId;
}
/** Who runs for whom before this batter, or null. A run has to matter, and the game to be late. */
export const pinchRunnerBrain = (
  now: Situation,
  runners: readonly (Player | null)[],
  team: Bench,
): Swap | null => {
  const late = clamp(1.2 - (inningsLeft(now, team.innings) - 1) * 0.27, 0, 1);
  const matters = late * (ONE_RUN[lead(now, now.batting)] ?? 0.1);
  if (matters <= 0) return null;
  const later = turnsLeft(now, team.innings);
  let best: (Swap & { worth: number }) | null = null;
  // Nobody runs for someone who is a fly ball away from scoring.
  runners.slice(0, 2).forEach((runner, bag) => {
    // The run that counts is the one in front.
    if (!runner || (bag === 0 && now.bases[1] && lead(now, now.batting) >= -1)) return;
    for (const player of team.bench) {
      const faster = player.ratings.speed - runner.ratings.speed;
      const loses = Math.max(0, bat(runner) - bat(player)) * (later + 0.15) * 0.35;
      const worth = faster * matters * (bag === 0 ? 1 : 0.85) - loses;
      if (!best || worth > best.worth) best = { out: runner.id, on: player.id, worth };
    }
  });
  const found = best as (Swap & { worth: number }) | null;
  const wants = 1.5 + spared(now, team) / 5;
  return found && found.worth >= wants ? { out: found.out, on: found.on } : null;
};

export interface StealView {
  from: 1 | 2;
  /** The batter who is up is worse than the rest of the lineup. */
  lightBat: boolean;
  /** Share of the teammates in the lineup who are quicker than the runner. */
  quicker: number;
  style: ManagerStyle;
}
/** Chance above the least one that a steal needs, by the base it starts from and the outs. */
const STEAL_EXTRA = { 1: [0.116, 0.108, 0.1], 2: [0.1, 0.07, 0.095] } as const;
/**
 * The chance a steal needs. With two out a runner has little to lose on first, and on second
 * nothing to gain. A team that is far behind waits for a big inning.
 */
export const styledStealNeeds = (
  now: Situation,
  least: number,
  { from, lightBat, quicker, style }: StealView,
): number => {
  const ahead = lead(now, now.batting);
  if (ahead <= -5 || ahead >= 7) return 1;
  const behind = ahead < -1 ? (-1 - ahead) * 0.025 : 0;
  const extra =
    STEAL_EXTRA[from][Math.min(now.outs, 2)]! +
    (lightBat ? -0.01 : 0.02) +
    behind +
    (ahead >= 5 ? 0.06 : 0) +
    // The quickest have a green light, the slowest need a gift.
    (quicker - 0.35) * 0.14 -
    trait(style.steals) * 0.022;
  return least + Math.max(-0.08, extra);
};

const FASTBALL_COUNT = 0.03;
/** Is this the pitch to run on? Everybody looks for it on the first one, and a slow one is best. */
export const isPitchForStyle = ({ balls, strikes }: Situation, toSpare: number): boolean => {
  if (balls === 3) return false;
  const wants = balls + strikes === 0 ? 0.05 : balls > strikes ? FASTBALL_COUNT : 0;
  return toSpare >= wants;
};

/** How good an arm is against this batter, less what is missing after yesterday. */
const armValue = (arm: Player, batter: Player): number => {
  const { velocity, control, movement } = arm.ratings;
  return velocity + control + movement + (batSide(batter, arm) === arm.throws ? OTHER_HAND / 2 : 0);
};
const SPARED = 24;
const worthNow = (arm: Player, batter: Player): number =>
  armValue(arm, batter) - SPARED * tired(arm);

const isSaveSpot = (now: Situation, side: Side, innings: number): boolean => {
  const ahead = lead(now, side);
  return now.inning >= innings && ahead >= 1 && ahead <= 3;
};

/** 0 in a game that is decided, 1 in a close and late one. */
const weight = (now: Situation, innings: number): number =>
  clamp((closeness(now, innings) - 0.5) / 1.1, 0, 1);

/** The closer the game, the better the arm. The best one waits for the ninth unless it can't wait. */
export const styledReliever = (
  now: Situation,
  side: Side,
  arms: readonly Player[],
  batter: Player,
  innings: number,
): PlayerId => {
  const spare = arms.filter((arm) => !arm.startsSoon);
  const bullpen = spare.length > 0 ? spare : arms;
  const matters = weight(now, innings);
  const isLast = now.inning >= innings;
  const ranked = bullpen
    .map((arm, i) => ({ arm, i, able: armValue(arm, batter) }))
    .sort((a, b) => b.able - a.able || a.i - b.i);
  // In a tied or lost ninth nobody waits for a save, and in the eighth only a jam brings him in.
  const holds = !isLast && ranked.length > 1 && lead(now, side) >= 0 ? ranked[0] : null;
  const worth = ({ arm, able }: (typeof ranked)[number]): number =>
    able * (2 * matters - 1) - SPARED * tired(arm) - (arm.id === holds?.arm.id ? 12 : 0);
  const [on] = ranked
    .map((one) => ({ one, worth: worth(one) }))
    .sort((a, b) => b.worth - a.worth || (matters >= 0.5 ? a.one.i - b.one.i : b.one.i - a.one.i));
  return on!.one.arm.id;
};

/** A reliever faces three batters or ends the inning, as in the majors since 2020. */
const LEAST_FACED = 3;

/** Which reliever comes in now, or null to leave the pitcher in. Asked before each new batter. */
export const styledHook = (
  now: Situation,
  side: Side,
  pitcher: Player,
  arms: readonly Player[],
  batter: Player,
  { starter, fresh, innings, style }: HookView,
): PlayerId | null => {
  const bullpen = arms.filter((arm) => !arm.startsSoon);
  if (bullpen.length === 0) return null;
  const { pitches, battersFaced, allowed, settings } = now.teams[side];
  if (pitches === 0 || (!fresh && battersFaced < LEAST_FACED)) return null;
  const ahead = lead(now, side);
  const left = inningsLeft(now, innings);
  const hook = trait(style.hook);
  const sooner = settings.quickHook - 0.5;
  const matters = weight(now, innings);
  const shape = 1 - 0.12 * tired(pitcher);
  // Arms that are left for the innings that are left. With too few, whoever is in goes longer.
  const rested = bullpen.filter((arm) => tired(arm) < 0.5).length;
  const short = clamp(left - rested, 0, 3);
  // In a game that is decided nobody spends another arm.
  const decided = Math.abs(ahead) >= 6 ? 1 : 0;
  const jam = now.bases.filter(Boolean).length;
  const on = styledReliever(now, side, bullpen, batter, innings);
  const next = bullpen.find((arm) => arm.id === on)!;
  if (starter) {
    const gem = allowed === 0 && now.inning >= innings - 2;
    const seen = now.teams[other(side)].turns[batter.id] ?? 0;
    const most =
      (88 +
        pitcher.ratings.stamina * 0.3 -
        sooner * 50 -
        6 * hook +
        (gem ? 20 : clamp((2 - allowed) * 4, -18, 6)) +
        short * 4 +
        decided * 4) *
      shape;
    // Nobody starts an inning he won't finish.
    if (fresh) return pitches >= most - 14 ? on : null;
    const trouble = jam > 0 ? 3 + 4 * matters + (seen >= 2 ? 2 : 0) : 0;
    return pitches >= most - trouble ? on : null;
  }
  const most = (27 + pitcher.ratings.stamina * 0.3 - sooner * 20 - 1.5 * hook + short * 8 + decided * 14) * shape;
  const better = worthNow(next, batter) - worthNow(pitcher, batter);
  if (fresh) {
    if (isSaveSpot(now, side, innings) && better >= 4) return on;
    // An inning each, and a second one for whoever got through the first in no time.
    return pitches >= most - 15 ? on : null;
  }
  if (pitches >= most + 4) return on;
  // Someone who gets hit in a close game, or the wrong hand for the batter who can decide it.
  const hit = allowed >= 1 && jam > 1 && matters > 0.3;
  const wrongHand = jam > 0 && matters > 0.45 && better >= 6 - hook;
  return hit || wrongHand ? on : null;
};
export interface HookView {
  starter: boolean;
  /** No pitch yet in this half inning. */
  fresh: boolean;
  innings: number;
  style: ManagerStyle;
}
