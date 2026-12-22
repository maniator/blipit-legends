import { mirrored, oval, type Pen } from "../pen/Pen";

interface SnoutOptions {
  /** Height of the nose. */
  y: number;
  open?: boolean;
  nose?: string;
  /** Color of the whisker pads. */
  pads?: string;
  stretch?: number;
}

const drawOpenMouth = (pen: Pen): void => {
  const { colors } = pen;
  const mouth = mirrored("0,8 15,9! 14,20 9,28 0,30", 0);
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(0, 30, 9, 8), colors.tongue);
    pen.fill("-12,8! -5,8! -8,20!", colors.cream);
    pen.fill("12,8! 5,8! 8,20!", colors.cream);
    pen.fill("-11,32! -10,22! -7,32!", colors.cream);
    pen.fill("11,32! 10,22! 7,32!", colors.cream);
  });
};

/** The nose, whisker pads and mouth of a cat, dog or bear. */
export const drawSnout = (pen: Pen, options: SnoutOptions): void => {
  const { colors } = pen;
  const { y, open = true, nose = colors.ink, pads = colors.cream, stretch } = options;
  pen.place({ x: 50, y, stretch }, () => {
    if (open) drawOpenMouth(pen);
    pen.inked(mirrored("0,-1 9,-4 18,1 19,9 11,14.6 3,13 0,10", 0), pads);
    pen.inked(mirrored("0,-10 8,-10 10,-6.4 5,-.6 0,.6", 0), nose);
    pen.line("0,0 0,8", 2);
    if (pen.small) return;
    pen.bothSides(() => {
      pen.fill(oval(9, 5, 1), colors.ink);
      pen.fill(oval(13, 7, 1), colors.ink);
      pen.fill(oval(12, 2.6, 1), colors.ink);
    }, 0);
  });
};
