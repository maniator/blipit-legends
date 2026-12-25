import { lightnessOf } from "../pen/color";
import type { Palette } from "../pen/palette";
import { oval, type Pen } from "../pen/Pen";

interface BallOptions {
  x: number;
  y: number;
  radius: number;
  turn?: number;
}

const seamColor = ({ main, accent, brighter, darker }: Palette): string => {
  if (lightnessOf(brighter) > 0.8) return darker;
  return accent !== brighter || lightnessOf(accent) < 0.75 ? accent : main;
};

export const drawBall = (pen: Pen, { x, y, radius, turn = 20 }: BallOptions): void => {
  const { colors, small } = pen;
  const seam = seamColor(colors);
  pen.place({ x, y, scale: radius / 10, turn }, () => {
    const ball = oval(0, 0, 10);
    pen.outline(ball, colors.cream);
    pen.inside(ball, () => {
      pen.fill("-12,2! -8,8 2,8.6 12,0! 12,12! -12,12!", colors.creamShade);
      for (const side of [1, -1]) {
        pen.place({ stretch: side }, () => {
          pen.line("8,-9 4.2,0 8,9", small ? 2 : 1.3, seam);
          if (small) return;
          for (const height of [-5, -1.7, 1.7, 5]) {
            const inner = `${3 + Math.abs(height) * 0.24},${height - 0.6}`;
            const rise = height > 0 ? 1.4 : -1.4;
            const outer = `${6.6 + Math.abs(height) * 0.2},${height + rise - 0.3}`;
            pen.line(`${inner} ${outer}`, 1.1, seam);
          }
        });
      }
    });
  });
};

interface BatOptions {
  /** The knob, at the end of the handle. */
  x: number;
  y: number;
  length: number;
  turn: number;
}

export const drawBat = (pen: Pen, { x, y, length, turn }: BatOptions): void => {
  const { colors } = pen;
  pen.place({ x, y, turn, scale: length / 60 }, () => {
    const bat = "-2.2,0! -2,-20 -5.4,-42 -5,-55 0,-59.5 5,-55 5.4,-42 2,-20 2.2,0!";
    pen.outline(bat, colors.doughLight);
    pen.inside(bat, () =>
      pen.fill("-7,-62! -1.8,-60! -2.6,-40 -.6,-20! -.6,0! -7,0!", colors.doughShade),
    );
    if (!pen.small) pen.fill("-2.3,-14! 2.3,-14! 2.3,0! -2.3,0!", colors.accent);
    pen.outline(oval(0, 1, 4, 2.4), colors.doughLight);
  });
};

interface MittColors {
  leather: string;
  shade: string;
}

/** A fielder's mitt around 0, 0, about 70 wide. */
export const drawMitt = (pen: Pen, { leather, shade }: MittColors): void => {
  const mitt =
    "-20,28 -29,14 -31,-2! -36,-14 -33,-22 -26,-21 -21,-10! -22,-26 -18,-35 -10,-35 -6,-27! -4,-37 4,-41 11,-37 12,-28! 17,-34 25,-33 28,-25 28,-8 30,8 25,24 12,33 -6,34";
  pen.outline(mitt, leather);
  pen.inside(mitt, () => pen.fill("-40,-40! -28,-26! -26,-4 -20,16 -4,30 0,40! -40,40!", shade));
  pen.brush("-6,-28 -6,-19 -8,-14", 2.4);
  pen.brush("12,-29 12,-20 10,-14", 2.4);
  if (pen.small) return;
  for (const [x, y] of [
    [-15, 29],
    [-5, 31.6],
    [6, 31],
    [16, 27.6],
  ]) {
    pen.line(`${x - 1.6},${y - 2.6} ${x + 1.6},${y + 1}`, 1.8, pen.colors.accent);
  }
};

/** A ball with a bite taken out of it. */
export const drawBittenBall = (pen: Pen, { x, y, radius }: BallOptions): void => {
  const { colors } = pen;
  const seam = lightnessOf(colors.brighter) > 0.8 ? colors.darker : colors.brighter;
  pen.place({ x, y, scale: radius / 10 }, () => {
    const ball =
      "2,-9.8! 7,-7.2 10,0 7,7.2 0,10 -7,7.2 -10,0! -6.8,-.6 -5.4,-3.6! -2.6,-3.4 -1.4,-6.4! 1.4,-6.4 2,-9.8!";
    pen.outline(ball, colors.cream);
    pen.inside(ball, () => {
      for (const side of [1, -1]) {
        pen.place({ stretch: side }, () => {
          pen.line("8,-9 4.2,0 8,9", 1.4, seam);
          for (const height of [-4, 0, 4]) {
            pen.line(`3.6,${height} 6.8,${height}`, 1.1, seam);
          }
        });
      }
    });
    if (pen.small) return;
    pen.outline(oval(-9.4, -9.4, 1.7), colors.cream, 0.7);
    pen.outline(oval(-5, -12.6, 1.2), colors.cream, 0.7);
  });
};
