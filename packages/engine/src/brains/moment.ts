import type { ManagerStyle, Player, PlayerId, Side, Situation } from "../contract";
import { clamp, exp } from "../math";
import { batSide, tired } from "../people";
import { lead, SPARED } from "./manager";

/*
 * How the computer manages a team that has a `ManagerStyle`. Nothing here waits for a certain
 * inning: each choice weighs what the moment is worth against who would be left afterwards. It
 * rolls no dice, so the same situation always gets the same decision from the same manager.
 *
 * The numbers were set by comparing thousands of games with the major leagues, in
 * `testing/managing.ts`. `manager.ts` has what managers without a style go by, and what both share.
 */

/** Innings left, with the one being played. Extra innings are all the last one. */
const inningsLeft = (now: Situation, innings: number): number =>
  Math.max(1, innings - now.inning + 1);

/** One trait, as an average manager has it when it is missing or isn't a number. */
const trait = (style: ManagerStyle, name: keyof ManagerStyle): number =>
  Number.isFinite(style[name]) ? clamp(style[name], -1, 1) : 0;

/** Variance of the runs that two teams score in an inning. */
const VARIES = 2.2;
/**
 * How much one run changes who wins, against the first inning of a tied game of nine, which is 1.
 * It is 3 in a tied ninth, and close to 0 once the game is decided.
 */
export const closeness = (now: Situation, innings: number): number => {
  const ahead = lead(now, 0);
  const left = VARIES * inningsLeft(now, innings);
  return exp((-ahead * ahead) / (2 * left)) * Math.sqrt((9 * VARIES) / left);
};
/** 0 in a game that is decided, 1 in a close and late one. */
const weight = (now: Situation, innings: number): number =>
  clamp((closeness(now, innings) - 0.5) / 1.1, 0, 1);

/** What a hitter's points of contact are worth together with the rest of his bat. */
const bat = ({ ratings }: Player): number => ratings.contact + ratings.power * 0.7;
/** What batting from the other side than the pitcher throws from is worth, in the same points. */
const OTHER_HAND = 9;
/** A player over a whole game: legs and glove count too. */
const allRound = (player: Player): number =>
  bat(player) + (player.ratings.speed + player.ratings.fielding) * 0.8;

/** Turns at bat that a spot in the order still has after this one. */
const turnsLeft = (now: Situation, innings: number): number =>
  ((inningsLeft(now, innings) - 1) * 4.2) / 9;

export interface BenchView {
  /** Everyone who is still on it. */
  bench: readonly Player[];
  /** How many have left it already. */
  gone: number;
  innings: number;
  style: ManagerStyle;
}

export interface PinchHitter {
  id: PlayerId;
  /** What he is worth more than the batter who is up, in points of contact. */
  worth: number;
}
/** The bench as pinch hitters for the batter who is up, best first. */
export const rankPinchHitters = (
  now: Situation,
  batter: Player,
  pitcher: Player,
  { bench, innings }: Pick<BenchView, "bench" | "innings">,
): PinchHitter[] => {
  const ahead = lead(now, now.batting);
  // A team that is ahead would rather keep its gloves in.
  const needsRuns = ahead > 0 ? Math.max(0.6, 0.95 - ahead * 0.06) : ahead < -4 ? 0.9 : 1;
  const scoring = now.bases[1] || now.bases[2] ? 1.1 : 1;
  const hand = (player: Player) => (batSide(player, pitcher) === pitcher.throws ? 0 : OTHER_HAND);
  return bench
    .map((player, i) => {
      const better = bat(player) - bat(batter);
      // A bat that is simply better counts for half, or a team with a good bench would empty it.
      const gains = hand(player) - hand(batter) + (better > 0 ? better * 0.5 : better);
      const loses =
        Math.max(0, allRound(batter) - allRound(player)) * turnsLeft(now, innings) * 0.5;
      return { id: player.id, worth: gains * needsRuns * scoring - loses, i };
    })
    .sort((a, b) => b.worth - a.worth || a.i - b.i)
    .map(({ id, worth }) => ({ id, worth }));
};

/**
 * Who bats for the batter who is up, or null. Mostly for the other hand against a reliever, and
 * the more readily the fewer turns the batter would still have.
 */
export const pinchHitterBrain = (
  now: Situation,
  batter: Player,
  pitcher: Player,
  { starter, ...team }: BenchView & { starter: boolean },
): PlayerId | null => {
  const [best] = rankPinchHitters(now, batter, pitcher, team);
  const later = inningsLeft(now, team.innings) - 1;
  const wants =
    7 +
    (1.4 * later) / Math.max(1, team.bench.length) +
    2 * team.gone -
    1.2 * trait(team.style, "bench") +
    // The starter is on his way out, and then the other hand may be wanted against his reliever.
    (starter ? 8 : 0);
  return best && best.worth >= wants ? best.id : null;
};

/** How much a single run is worth going for, by how far ahead a team is. Nothing beyond that. */
const ONE_RUN = new Map([[-2, 0.45], [-1, 1], [0, 0.85], [1, 0.65], [2, 0.5], [3, 0.35]]); // prettier-ignore

export interface PinchRunner {
  out: PlayerId;
  on: PlayerId;
}
/** Who runs for whom before this batter, or null. A run has to matter, and the game to be late. */
export const pinchRunnerBrain = (
  now: Situation,
  /** On first and on second. From third a fly ball brings anyone home. */
  runners: readonly [Player | null, Player | null],
  { bench, gone, innings, style }: BenchView,
): PinchRunner | null => {
  const ahead = lead(now, now.batting);
  const late = clamp(1.2 - (inningsLeft(now, innings) - 1) * 0.27, 0, 1);
  const matters = late * (ONE_RUN.get(ahead) ?? 0);
  if (matters === 0) return null;
  const [onFirst, onSecond] = runners;
  // The run that counts is the one in front.
  const runner = onSecond && ahead >= -1 ? onSecond : onFirst;
  if (!runner) return null;
  const again = (turnsLeft(now, innings) + 0.15) * 0.35;
  const [best] = bench
    .map((player, i) => {
      const faster = player.ratings.speed - runner.ratings.speed;
      const worse = Math.max(0, bat(runner) - bat(player));
      return { on: player.id, i, worth: faster * matters - worse * again };
    })
    .sort((a, b) => b.worth - a.worth || a.i - b.i);
  const wants = 1 + 0.4 * gone - 0.3 * trait(style, "bench");
  return best && best.worth >= wants ? { out: runner.id, on: best.on } : null;
};

export interface StealView {
  from: 1 | 2;
  /** The batter who is up is worse than the rest of the lineup. */
  lightBat: boolean;
  runner: Player;
  lineup: readonly Player[];
  style: ManagerStyle;
}
/** Chance above the least one that a steal needs, by the base it starts from and the outs. */
const STEAL_EXTRA = { 1: [0.116, 0.108, 0.1], 2: [0.1, 0.06, 0.09] } as const;
/**
 * The chance a steal needs. The quickest of a team have a green light and the slowest need a gift,
 * so slow teams run too. A team that is far behind waits for a big inning.
 */
export const styledStealNeeds = (
  now: Situation,
  least: number,
  { from, lightBat, runner, lineup, style }: StealView,
): number => {
  const ahead = lead(now, now.batting);
  if (ahead <= -5 || ahead >= 7) return 1;
  const { speed } = runner.ratings;
  const others = lineup.filter(({ id }) => id !== runner.id).map(({ ratings }) => ratings.speed);
  const quicker = others.filter((other) => other > speed).length;
  const level = others.filter((other) => other === speed).length;
  const average = others.reduce((sum, other) => sum + other, speed) / (others.length + 1);
  const extra =
    STEAL_EXTRA[from][Math.min(now.outs, 2)]! +
    (lightBat ? -0.01 : 0.02) +
    (ahead < -1 ? (-1 - ahead) * 0.025 : 0) +
    (ahead >= 5 ? 0.06 : 0) +
    ((quicker + level / 2) / Math.max(1, others.length) - 0.35) * 0.14 +
    // A team that is quick all through doesn't run at every chance either.
    Math.max(0, average) * 0.005 -
    trait(style, "steals") * 0.022;
  return least + Math.max(0, extra);
};

/** Is this the pitch to run on? Everybody looks for it on the first one, and a slow one is best. */
export const isPitchForStyle = ({ balls, strikes }: Situation, toSpare: number): boolean =>
  balls < 3 && toSpare >= (balls + strikes === 0 ? 0.05 : balls > strikes ? 0.03 : 0);

/** How good an arm is, whoever bats. */
const stuff = ({ ratings }: Player): number =>
  ratings.velocity + ratings.control + ratings.movement;
/** The same against this batter. */
const against = (arm: Player, batter: Player): number =>
  stuff(arm) + (batSide(batter, arm) === arm.throws ? OTHER_HAND / 2 : 0);
/** The same, less what is missing after yesterday. */
const worthNow = (arm: Player, batter: Player): number =>
  against(arm, batter) - SPARED * tired(arm);

const isSave = (now: Situation, side: Side, innings: number): boolean =>
  now.inning >= innings && lead(now, side) >= 1 && lead(now, side) <= 3;

/** Points that the closer counts for less while he waits for his ninth. */
const CLOSER_WAITS = 12;
/**
 * Who comes in, once somebody has to. The closer it is, the better the arm. The best of them, the
 * closer, gets the save, and until then he waits unless the game hangs on it.
 */
export const styledReliever = (
  now: Situation,
  side: Side,
  arms: readonly Player[],
  batter: Player,
  innings: number,
): PlayerId => {
  const spare = arms.filter((arm) => !arm.startsSoon);
  const bullpen = spare.length > 0 ? spare : arms;
  const closer = bullpen.reduce((best, arm) => (stuff(arm) > stuff(best) ? arm : best));
  const ahead = lead(now, side);
  if (isSave(now, side, innings) && tired(closer) < 0.5) return closer.id;
  // Three ahead late is still a game to win. A team that is behind spares its best for tomorrow.
  const setUp = ahead === 3 && now.inning >= innings - 2 ? 0.65 : 0;
  const most = ahead < 0 ? 0.6 : 1;
  const matters = clamp(weight(now, innings), setUp, most);
  const waits = bullpen.length > 1 && (now.inning < innings || ahead < 0);
  const [on] = bullpen
    .map((arm, i) => {
      const worth = against(arm, batter) * (2 * matters - 1) - SPARED * tired(arm);
      return { arm, i, worth: worth - (waits && arm === closer ? CLOSER_WAITS : 0) };
    })
    .sort((a, b) => b.worth - a.worth || (matters >= 0.5 ? a.i - b.i : b.i - a.i));
  return on!.arm.id;
};

export interface HookView {
  starter: boolean;
  /** No pitch yet in this half inning. */
  fresh: boolean;
  innings: number;
  style: ManagerStyle;
}

/** A pitcher faces three batters or ends the inning, as in the majors since 2020. */
const LEAST_FACED = 3;
/** Pitches that an inning takes. */
const AN_INNING = 14;

/** Which reliever comes in now, or null to leave the pitcher in. Asked before each new batter. */
export const styledHook = (
  now: Situation,
  side: Side,
  pitcher: Player,
  arms: readonly Player[],
  batter: Player,
  { starter, fresh, innings, style }: HookView,
): PlayerId | null => {
  // Whoever starts one of the next games is not used up in relief.
  const bullpen = arms.filter((arm) => !arm.startsSoon);
  const { pitches, battersFaced, allowed, settings } = now.teams[side];
  if (bullpen.length === 0 || pitches === 0) return null;
  if (!fresh && battersFaced < LEAST_FACED) return null;
  const on = styledReliever(now, side, bullpen, batter, innings);
  const next = bullpen.find((arm) => arm.id === on)!;
  const hook = trait(style, "hook");
  const matters = weight(now, innings);
  const jam = now.bases.filter(Boolean).length;
  // With fewer rested arms than innings whoever is in goes longer, and in a game that is decided
  // nobody spends another one.
  const rested = bullpen.filter((arm) => tired(arm) < 0.5).length;
  const short = clamp(inningsLeft(now, innings) - rested, 0, 3);
  const decided = Math.abs(lead(now, side)) >= 6;
  // One who came in tired doesn't last as long.
  const shape = 1 - 0.12 * tired(pitcher);
  const sooner = settings.quickHook - 0.5;
  const { stamina } = pitcher.ratings;
  if (starter) {
    const gem = allowed === 0 && now.inning >= innings - 2;
    const most =
      (87 + stamina * 0.3 - sooner * 50 - 6 * hook + short * 4 + (decided ? 4 : 0)) * shape +
      (gem ? 20 : clamp((2 - allowed) * 2, -9, 4));
    // Nobody starts an inning he won't finish.
    if (fresh) return pitches >= most - AN_INNING ? on : null;
    const timesSeen = now.teams[side === 0 ? 1 : 0].turns[batter.id] ?? 0;
    const trouble = jam > 0 ? 3 + 4 * matters + (timesSeen >= 2 ? 2 : 0) : 0;
    return pitches >= most - trouble ? on : null;
  }
  const most =
    (27 + stamina * 0.3 - sooner * 20 - 1.5 * hook + short * 8 + (decided ? 14 : 0)) * shape;
  const better = worthNow(next, batter) - worthNow(pitcher, batter);
  // An inning each, two for whoever got through the first in no time, and the closer closes.
  if (fresh)
    return pitches >= most - AN_INNING || (isSave(now, side, innings) && better >= 4) ? on : null;
  if (pitches >= most + 4) return on;
  if (jam === 0) return null;
  // Someone who is being hit in a close game, or whose hand suits the batter who can decide it.
  const isHit = allowed >= 1 && jam > 1 && matters > 0.3;
  const wrongHand =
    batSide(batter, pitcher) !== pitcher.throws && batSide(batter, next) === next.throws;
  return isHit || (wrongHand && matters > 0.4 && better >= 4 - 2 * hook) ? on : null;
};
