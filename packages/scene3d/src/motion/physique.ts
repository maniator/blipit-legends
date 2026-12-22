/** The size and build of one person. */
export interface Physique {
  /** Relative to the 1.83 m reference athlete. */
  height: number;
  /** Blend amounts for the body shapes in the model files, 0–1. */
  heavy: number;
  lean: number;
  power: number;
}
