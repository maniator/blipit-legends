import { fnv1a, seededRandom } from "../base";

/** How someone is built. */
export interface Body {
  /** In centimetres. */
  height: number;
  /** From −1, slight, to 1, massive. */
  bulk: number;
  /** How much of the bulk is belly rather than muscle, from 0 to 0.8. */
  softness: number;
}

export const SHORTEST = 173;
export const TALLEST = 201;
export const SOFTEST = 0.8;

/** Weight that leaves a generated body's build unchanged. */
export const REFERENCE_BODY_HEIGHT_CM = 183;
export const referenceWeightKg = (height: number): number =>
  85 * (height / REFERENCE_BODY_HEIGHT_CM) ** 2;

/** What a body leans on, each from −1 for the worst to 1 for the best. */
export interface BodyRatings {
  power?: number;
  speed?: number;
  velocity?: number;
  stamina?: number;
}

/** Usual height in centimetres, how solid (+) or slight (−) people there are, and how stocky. */
const TYPICAL: Record<string, readonly [height: number, bulk: number, stocky?: number]> = {
  P: [190, -0.05],
  C: [186, 0.35, 0.25],
  "1B": [190.5, 0.35],
  "2B": [182.5, -0.2],
  SS: [185, -0.25],
  "3B": [187, 0.15],
  LF: [187.5, 0.05],
  CF: [185.5, -0.3],
  RF: [188.5, 0.1],
  DH: [188.5, 0.4],
};
const ANYONE: (typeof TYPICAL)[string] = [187.5, 0];

export const clamp = (v: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, v));

/** A repeatable value from −1 to 1 that is usually near 0. */
const own = (id: string, name: string): number => {
  const next = seededRandom(parseInt(fnv1a(`${name}:${id}`), 16));
  return next() + next() - 1;
};

/**
 * How tall and how solidly built a new player is. Position and ratings only lean on what the
 * person was given at birth, so there are always exceptions, and every step is gradual. Says
 * nothing about faces or skin.
 */
export const drawBody = (
  playerId: string,
  { position, power = 0, speed = 0, velocity = 0, stamina = 0 }: BodyRatings & { position: string },
): Body => {
  const [typical, solid, stocky = 0] =
    TYPICAL[["SP", "RP"].includes(position) ? "P" : position] ?? ANYONE;
  return {
    height: clamp(
      typical + 11 * own(playerId, "height") + 1.5 * power - 1.5 * speed + 1.9 * velocity,
      SHORTEST,
      TALLEST,
    ),
    bulk: clamp(
      solid + 0.9 * own(playerId, "bulk") + 0.25 * power - 0.3 * speed + 0.1 * velocity,
      -1,
      1,
    ),
    softness: clamp(
      0.12 + stocky + 0.6 * own(playerId, "soft") - 0.15 * speed - 0.15 * stamina,
      0,
      SOFTEST,
    ),
  };
};
