import { circle, fill, outlined, outlinedLine, place } from "../art";
import { CREAM } from "../capColors";
import type { LetterObject } from "../letterObject";

export const boots: LetterObject = {
  letterBox: [11, 3, 78, 74],
  inFront: (colors) => {
    const boot = [
      outlined("M-9 -16H6V-1C12 -1 19 2 19 9V12H-9Z", colors.object),
      outlined("M-11 11H20V17H-11Z", CREAM),
    ];
    return [
      place({ x: 33, y: 78, scale: 1.05, turn: -8 }, boot),
      place({ x: 64, y: 78, scale: 1.05, turn: 4 }, boot),
    ];
  },
};

export const scooter: LetterObject = {
  letterBox: [20, 6, 64, 70],
  inFront: (colors) => [
    outlinedLine("M20 77H76L86 26H78", 5.4, colors.object),
    [24, 78].map((x) =>
      place({ x, y: 83 }, [
        outlined(circle(0, 0, 10.4), colors.object),
        fill(circle(0, 0, 5), colors.creamObject ? colors.outline : CREAM),
      ]),
    ),
  ],
};

export const spring: LetterObject = {
  letterBox: [12, 3, 76, 66],
  behind: (colors) => outlinedLine("M34 64 68 70 32 77 68 84 32 91", 6, colors.object),
  inFront: (colors) => outlinedLine("M28 94H72", 5, colors.object),
};

export const speedLines: LetterObject = {
  letterBox: [24, 8, 70, 82],
  behind: (colors) => outlined("M6 24H56V34H12ZM2 46H56V56H8ZM8 68H56V78H14Z", colors.object),
};

export const bites: LetterObject = {
  letterBox: [7, 6, 86, 88],
  bitten: true,
};
