import type { Point } from "../pen/geometry";
import type { Palette } from "../pen/palette";
import type { Pen } from "../pen/Pen";

/** Where a pose, a face and a cap go on the food, which is drawn around 0, 0. */
export interface FoodBody {
  /** The color behind the eyes. */
  skin: keyof Palette;
  /** The middle of the face. */
  face: Point & { scale: number };
  /** The right shoulder; the left one mirrors it. */
  arm: Point;
  /** The top of the right leg; the left one mirrors it. */
  leg: Point;
  /** The top of the head, where a cap or rabbit ears go. */
  top: Point;
  /** Size of the cap. Food without it wears none. */
  capScale?: number;
  /** The food is a ring and its hole is the mouth. */
  mouthInHole?: boolean;
  eyeGap?: number;
  /** From the middle of the face down to the mouth. */
  mouthDrop?: number;
  mouthScale?: number;
  /** Widens thin food in the small logo, where it would leave no room for a face. */
  stretchWhenSmall?: number;
}

export interface Food extends FoodBody {
  draw: (pen: Pen) => void;
}
