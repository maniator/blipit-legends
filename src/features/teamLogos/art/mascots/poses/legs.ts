import type { FoodBody } from "../foods/types";
import { drawLimb, drawShoe } from "../parts/limbs";
import type { Pen } from "../pen/Pen";

/** Two legs that stand still. */
export const drawLegs = (pen: Pen, { leg: { x, y } }: FoodBody): void => {
  for (const side of [-1, 1]) {
    drawLimb(pen, `${side * x},${y - 3} ${side * (x + 1)},${y + 7}`, 4);
    drawShoe(pen, { x: side * (x + 1), y: y + 9, scale: 0.9, flip: side < 0 });
  }
};
