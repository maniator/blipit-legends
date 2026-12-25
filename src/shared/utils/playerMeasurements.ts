import { MAX_PLAYER_WEIGHT_KG, MIN_PLAYER_WEIGHT_KG, referenceWeightKg } from "@blipit/league";

export const CM_PER_INCH = 2.54;
export const KG_PER_POUND = 0.45359237;

/** The estimated weight shown for a player who has not set one. */
export const defaultPlayerWeightLb = (height: number): number =>
  Math.round(referenceWeightKg(height) / KG_PER_POUND);

export const playerWeightKg = (look: {
  height: number;
  bulk?: number;
  softness?: number;
  weightKg?: number;
}): number | undefined => {
  const { height, bulk, softness, weightKg } = look;
  if (
    Number.isFinite(height) &&
    typeof bulk === "number" &&
    Number.isFinite(bulk) &&
    typeof softness === "number" &&
    Number.isFinite(softness)
  ) {
    const build = Math.max(-1, Math.min(1, bulk));
    const definition = Math.max(0, Math.min(0.8, softness));
    const weight = referenceWeightKg(height) * (1 + 0.18 * build + 0.08 * (definition - 0.4));
    return Math.max(MIN_PLAYER_WEIGHT_KG, Math.min(MAX_PLAYER_WEIGHT_KG, weight));
  }
  if (typeof weightKg === "number" && Number.isFinite(weightKg)) return weightKg;
  return Number.isFinite(height) ? defaultPlayerWeightLb(height) * KG_PER_POUND : undefined;
};
