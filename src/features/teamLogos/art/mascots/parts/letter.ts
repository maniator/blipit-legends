import { boundsOf, fromOutline } from "../pen/geometry";
import type { Pen } from "../pen/Pen";
import { LETTER_OUTLINES } from "./letterOutlines";

interface LetterOptions {
  x: number;
  y: number;
  height: number;
  fill: string;
}

/** A capital letter or digit with its middle at x, y. Draws nothing for other characters. */
export const drawLetter = (pen: Pen, letter: string, { x, y, height, fill }: LetterOptions) => {
  if (!Object.hasOwn(LETTER_OUTLINES, letter)) return;
  const path = fromOutline(LETTER_OUTLINES[letter]);
  const { left, top, right, bottom } = boundsOf(path);
  const scale = height / (bottom - top);
  const placement = {
    x: x - ((left + right) / 2) * scale,
    y: y - ((top + bottom) / 2) * scale,
    scale,
  };
  pen.place(placement, () => pen.fill(path, fill));
};
