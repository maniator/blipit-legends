import type { Drawing } from "../art";
import { circle, fill, outlined, outlinedLine, place, roundTo, symmetric } from "../art";
import { CREAM } from "../capColors";
import type { LetterObject } from "../letterObject";
import { pocketOf } from "../letterObject";

const waves: Drawing = (colors) =>
  outlined(
    "M3 76C10 62 24 60 30 68 26 68 25 73 30 75 36 77 40 62 54 62 62 62 64 68 60 69 56 71 58 76 64 76 72 76 76 62 88 63 94 64 97 70 97 76 95 92 74 96 50 96S5 92 3 76Z",
    colors.object,
  );

export const wave: LetterObject = { letterBox: [11, 3, 78, 78], inFront: waves };

export const whaleTail: LetterObject = {
  letterBox: [11, 32, 78, 54],
  behind: (colors, letter) =>
    place(
      { x: 50, y: letter.top + 6 },
      outlined(
        symmetric(-20, [
          [4, -34, 22, -36, 36, -32],
          [34, -20, 22, -14, 10, -14],
          [7, -8, 8, 0, 10, 12],
          [0, 12],
        ]),
        colors.object,
      ),
    ),
  inFront: (colors) => place({ x: 0, y: 4 }, waves(colors)),
};

export const leapingFish: LetterObject = {
  letterBox: [12, 32, 76, 64],
  standsOnTop: true,
  inFront: (colors, letter) =>
    place({ x: 50, y: letter.top - 1, turn: 30 }, [
      outlined(
        "M46 -46 24 -22C22 -30 14 -36 8 -38 10 -30 6 -22 0 -14-14 2-24 16-32 26-40 24-46 26-49 30-42 32-38 34-36 37-35 41-34 46-37 50-30 47-25 40-25 33-8 28 16 10 27 -14Z",
        colors.object,
      ),
      fill("M22 -17C14 0 -6 20 -26 31-8 26 14 10 25 -13Z", CREAM),
      fill(circle(18, -20, 2.6), colors.outline),
    ]),
};

export const anchor: LetterObject = {
  letterBox: [10, 8, 80, 80],
  inFront: (colors) =>
    place({ x: 62, y: 58, scale: 0.95, turn: 8 }, [
      outlined(
        "M-3 -18H-12V-24H-3V-26A7.5 7.5 0 1 1 4 -26V-24H13V-18H4V22C12 21 18 16 20 10L14 10 24 -3 32 11 27 11C24 26 10 34 .5 35-10 34-24 26-27 11L-32 11-24 -3-14 10-19 10C-17 16-11 21-3 22Z",
        colors.object,
      ),
      fill(circle(0.5, -32.6, 3), colors.outline),
    ]),
};

/** A bar through the middle of a wheel, 60 long and 6 wide. */
const spoke = (degrees: number): string => {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corner = (along: number, across: number): string =>
    `${roundTo(along * cos - across * sin)} ${roundTo(along * sin + across * cos)}`;
  return `M${corner(-30, 3)}L${corner(30, 3)}L${corner(30, -3)}L${corner(-30, -3)}Z`;
};

export const shipsWheel: LetterObject = {
  letterBox: [8, 6, 82, 84],
  inFront: (colors, letter) =>
    place({ x: Math.max(30, Math.min(70, pocketOf(letter).x + 8)), y: 66, scale: 0.95 }, [
      outlined([0, 45, 90, 135].map(spoke).join(""), colors.object),
      outlinedLine(circle(0, 0, 17), 6, colors.object),
      outlined(circle(0, 0, 6), CREAM),
    ]),
};
