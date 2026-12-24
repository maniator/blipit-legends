import {
  type Body,
  type PlayerLook,
  REFERENCE_BODY_HEIGHT_CM,
  referenceWeightKg,
} from "@blipit/league";

/** The size and build of one person. */
export interface Physique {
  /** Relative to the 1.83 m reference athlete. */
  height: number;
  /** Blend amounts for the body shapes in the model files, 0–1. */
  heavy: number;
  lean: number;
  power: number;
}

/** Height in centimetres of the athlete whom the models are made from. */
export const REFERENCE_HEIGHT = REFERENCE_BODY_HEIGHT_CM;

/** The blend of body shapes that shows a body as it is saved. */
export const shapeOf = ({
  height,
  bulk: savedBulk,
  softness,
  weightKg,
}: Body & Pick<PlayerLook, "weightKg">): Physique => {
  const referenceWeight = referenceWeightKg(height);
  const bulk =
    weightKg === undefined
      ? savedBulk
      : Math.max(-1, Math.min(1, savedBulk + (weightKg - referenceWeight) / 50));
  const solidity = Math.max(0, bulk);
  const muscle = Math.min(1, Math.max(0, 0.2 + 0.25 * bulk));
  return {
    height: height / REFERENCE_HEIGHT,
    heavy: solidity * softness,
    lean: Math.max(0, -bulk) * 0.9,
    power: muscle * 0.6 + solidity * (1 - softness) * 0.7,
  };
};
