import type { FoodBody } from "../foods/types";
import type { Mood } from "../parts/eyes";
import type { MouthKind } from "../parts/mouths";
import type { Pen } from "../pen/Pen";

/** What a food does with its arms and legs, and the face it makes. */
export interface Pose {
  mood: Mood;
  mouth: MouthKind;
  look: readonly [number, number];
  mouthShift?: number;
  /** Degrees the whole figure leans to the right. */
  lean?: number;
  /** `drawBehind` gives the figure ears, which the small logo needs too. */
  hasEars?: boolean;
  drawBehind?: (pen: Pen, body: FoodBody) => void;
  drawInFront: (pen: Pen, body: FoodBody) => void;
}
