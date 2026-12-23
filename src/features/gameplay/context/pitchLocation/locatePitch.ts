import type { OldPitchType } from "@feat/gameplay/constants/pitchTypes";

import type { EffectiveBatterSide } from "../handednessMatchup";
import type { BattedBallType } from "../pitchSimulation";
import type { PitchLocation, RecordedPitchOutcome } from "./types";

/**
 * Chooses where a pitch crossed the plate, given what already happened to it.
 *
 * The result comes first and the location follows, so this never influences a game.
 * The numbers below are tuning values aimed at how real pitches scatter.
 */

/** Pitches outside the zone miss by a visible gap, so none sits on the line of a drawn box. */
export const MIN_MISS = 1.03;
/** Farthest a pitch strays, and the tighter limit toward the batter (beyond it he is hit). */
export const MAX_MISS = 2.3;
export const MAX_MISS_INSIDE = 1.9;
/** Farthest from the middle a batter still offers at. */
export const MAX_CHASE = 1.9;

/** Beyond every other limit: a display should say "intentional walk" rather than draw a dot. */
const INTENTIONAL_WALK: PitchLocation = { x: 3, y: 0.5 };

const MAX_TRIES = 12;

interface Aim {
  x: number;
  y: number;
  spreadX: number;
  spreadY: number;
}

/** Usual spots for a right-handed pitcher, by batter side; mirrored for a left-hander. */
const PITCH_AIM: Record<
  OldPitchType,
  { x: Record<EffectiveBatterSide, number>; y: number; spreadX: number; spreadY: number }
> = {
  fastball: { x: { R: 0.15, L: -0.25 }, y: 0.3, spreadX: 0.8, spreadY: 0.85 },
  slider: { x: { R: 0.55, L: 0.35 }, y: -0.6, spreadX: 0.75, spreadY: 0.85 },
  curveball: { x: { R: 0.25, L: 0.2 }, y: -0.7, spreadX: 0.8, spreadY: 0.95 },
  changeup: { x: { R: -0.3, L: -0.55 }, y: -0.75, spreadX: 0.75, spreadY: 0.8 },
};

/** Share of missed swings that were at strikes; off-speed pitches get more chases. */
const WHIFF_IN_ZONE: Record<OldPitchType, number> = {
  fastball: 0.6,
  slider: 0.38,
  curveball: 0.35,
  changeup: 0.32,
};
const FOUL_IN_ZONE = 0.72;
const BUNT_IN_ZONE = 0.8;

/** Low pitches are beaten into the ground, high ones are lifted. */
const CONTACT_AIM: Record<BattedBallType, { y: number; spread: number; inZone: number }> = {
  weak_grounder: { y: -0.45, spread: 0.65, inZone: 0.68 },
  hard_grounder: { y: -0.45, spread: 0.45, inZone: 0.88 },
  line_drive: { y: 0, spread: 0.45, inZone: 0.9 },
  medium_fly: { y: 0.25, spread: 0.55, inZone: 0.8 },
  deep_fly: { y: 0.25, spread: 0.45, inZone: 0.9 },
  pop_up: { y: 0.6, spread: 0.6, inZone: 0.65 },
};

export interface LocatePitchOptions {
  outcome: RecordedPitchOutcome;
  pitchType?: OldPitchType | null;
  batterSide?: EffectiveBatterSide;
  pitcherHand?: "R" | "L";
  bunt?: boolean;
  battedBallType?: BattedBallType | null;
  /** The count before the pitch. */
  balls?: number;
  strikes?: number;
  /** Pitcher's control modifier (−20 … +20). Higher keeps pitches closer to their spot. */
  controlMod?: number;
  /** 1.0 (fresh) … 1.6 (exhausted). Tired pitchers scatter more and hang breaking balls. */
  fatigueFactor?: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Two decimals; adding 0 turns -0 into 0, which JSON could not carry through a save. */
const round = (value: number): number => Math.round(value * 100) / 100 + 0;

/**
 * Bell-shaped, mean 0 and spread 1. Built from sums alone because Math.log and Math.cos
 * may differ slightly between browsers, and a seed must look the same everywhere.
 */
const bell = (next: () => number): number => (next() + next() + next() + next() - 2) * Math.sqrt(3);

const isInZone = ({ x, y }: PitchLocation): boolean => Math.abs(x) <= 1 && Math.abs(y) <= 1;

const isClearMiss = ({ x, y }: PitchLocation): boolean =>
  Math.abs(x) >= MIN_MISS || Math.abs(y) >= MIN_MISS;

/** Moves a pitch the shortest way out of the zone. */
const pushOut = ({ x, y }: PitchLocation): PitchLocation =>
  Math.abs(x) >= Math.abs(y)
    ? { x: x < 0 ? -MIN_MISS : MIN_MISS, y }
    : { x, y: y < 0 ? -MIN_MISS : MIN_MISS };

const aimPitch = (
  {
    pitchType,
    batterSide = "R",
    pitcherHand = "R",
    balls = 0,
    strikes = 0,
    controlMod = 0,
    fatigueFactor = 1,
  }: LocatePitchOptions,
  inZone: boolean,
): Aim => {
  const type = pitchType ?? "fastball";
  const base = PITCH_AIM[type];
  const x = pitcherHand === "R" ? base.x[batterSide] : -base.x[batterSide === "R" ? "L" : "R"];
  const hang = type === "fastball" ? 0 : (fatigueFactor - 1) * 0.5;
  // Behind 3-0 or 3-1 he goes for the middle, unless this is one that got away.
  const needsStrike = inZone && balls === 3 && strikes < 2;
  const pull = needsStrike ? 0.6 : 1;
  const scatter =
    (1 - controlMod / 100) * (1 + (fatigueFactor - 1) * 0.4) * (needsStrike ? 0.85 : 1);
  return {
    x: x * pull,
    y: (base.y + hang) * pull,
    spreadX: base.spreadX * scatter,
    spreadY: base.spreadY * scatter,
  };
};

const chanceInZone = ({
  outcome,
  pitchType,
  bunt,
  battedBallType,
  balls = 0,
  strikes = 0,
}: LocatePitchOptions): number => {
  switch (outcome) {
    case "called_strike":
      return 1;
    case "ball":
    case "intentional_walk":
      return 0;
    case "swinging_strike": {
      const expanding = strikes === 2 && balls < 2;
      return WHIFF_IN_ZONE[pitchType ?? "fastball"] - (expanding ? 0.1 : 0);
    }
    case "foul":
      return FOUL_IN_ZONE;
    case "in_play":
      if (bunt) return BUNT_IN_ZONE;
      return battedBallType ? CONTACT_AIM[battedBallType].inZone : 0.8;
  }
};

const chooseAim = (options: LocatePitchOptions, inZone: boolean): Aim => {
  const aim = aimPitch(options, inZone);
  const { outcome, bunt, battedBallType, balls = 0, strikes = 0 } = options;
  if (outcome === "in_play" && bunt)
    return inZone ? { x: 0, y: 0.1, spreadX: 0.6, spreadY: 0.6 } : { ...aim, y: 0.1 };
  if (outcome === "in_play" && battedBallType) {
    const contact = CONTACT_AIM[battedBallType];
    // Contact off the plate needs the pitch's own wider scatter to get there.
    if (!inZone) return { ...aim, y: contact.y };
    return { x: aim.x * 0.5, y: contact.y, spreadX: contact.spread, spreadY: contact.spread };
  }
  // Well ahead in the count he can afford to waste one.
  if (outcome === "ball" && strikes === 2 && balls < 2)
    return { ...aim, spreadX: aim.spreadX * 1.25, spreadY: aim.spreadY * 1.25 };
  return aim;
};

/**
 * @param next Private random stream for this pitch (0 ≤ n < 1). Never the game's own.
 */
export const locatePitch = (next: () => number, options: LocatePitchOptions): PitchLocation => {
  const { outcome, batterSide = "R" } = options;
  const away = batterSide === "R" ? 1 : -1;
  if (outcome === "intentional_walk")
    return { x: INTENTIONAL_WALK.x * away, y: INTENTIONAL_WALK.y };

  const inZone = next() < chanceInZone(options);
  const aim = chooseAim(options, inZone);
  const farthest = outcome === "ball" ? MAX_MISS : MAX_CHASE;
  const limit = ({ x, y }: PitchLocation): PitchLocation => ({
    x: away * clamp(x * away, -Math.min(farthest, MAX_MISS_INSIDE), farthest),
    y: clamp(y, -farthest, farthest),
  });
  // A miss by an accurate pitcher can take a few throws, so let it wander a little more each time.
  const throwOne = (tries: number): PitchLocation => {
    const wander = inZone ? 1 : 1 + tries * 0.1;
    return {
      x: round(aim.x + bell(next) * aim.spreadX * wander),
      y: round(aim.y + bell(next) * aim.spreadY * wander),
    };
  };
  const isPossible = (spot: PitchLocation): boolean => {
    const { x, y } = limit(spot);
    return x === spot.x && y === spot.y && (inZone ? isInZone(spot) : isClearMiss(spot));
  };

  // Throwing again, rather than trimming, keeps pitches from piling up along the limits.
  let spot = throwOne(0);
  for (let tries = 1; tries < MAX_TRIES && !isPossible(spot); tries++) spot = throwOne(tries);
  if (isPossible(spot)) return spot;
  if (inZone) return { x: clamp(spot.x, -1, 1), y: clamp(spot.y, -1, 1) };
  const nearest = limit(spot);
  return isClearMiss(nearest) ? nearest : pushOut(nearest);
};
