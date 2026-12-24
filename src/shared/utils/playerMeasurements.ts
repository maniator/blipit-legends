import { referenceWeightKg } from "@blipit/league";

export const CM_PER_INCH = 2.54;
export const KG_PER_POUND = 0.45359237;

/** The estimated weight shown for a player who has not set one. */
export const defaultPlayerWeightLb = (height: number): number =>
  Math.round(referenceWeightKg(height) / KG_PER_POUND);
