import type { Art } from "../art";
import { circle, fill, line, outlined, place, roundTo } from "../art";
import { CREAM } from "../capColors";
import { baseball, STITCH_RED } from "../drawings/baseball";
import { bat } from "../drawings/longThings";
import type { LetterObject } from "../letterObject";
import { pocketOf } from "../letterObject";
import { withComet } from "./space";

export const ball: LetterObject = {
  letterBox: [8, 6, 84, 88],
  inFront: (_colors, letter) =>
    place({ ...pocketOf(letter), scale: letter.hole ? 0.8 : 1, turn: 20 }, baseball),
};

export const bigBall: LetterObject = {
  letterBox: [19, 18, 62, 64],
  behind: () => place({ x: 50, y: 50, scale: 2.7, turn: 20 }, baseball),
};

export const fastball = withComet(() => place({ x: 0, y: 0, scale: 0.95, turn: 20 }, baseball));

export const crossedBats: LetterObject = {
  letterBox: [18, 18, 64, 64],
  behind: (colors) =>
    [42, -42].map((turn) => place({ x: 50, y: 50, scale: 1.05, turn }, bat(colors))),
};

/** The swoosh under a name on a jersey. */
export const jerseySwoosh: LetterObject = {
  letterBox: [8, 4, 84, 74],
  inFront: (colors) =>
    outlined("M6 88C22 74 60 70 94 73 82 77 76 81 78 86 62 80 30 82 6 88Z", colors.object),
};

/** A curved seam with stitches, in font units: `edgeY` at both sides of the letter, `middleY` between. */
const seam = (glyphRight: number, edgeY: number, middleY: number): Art => {
  const steps = 12;
  const pointAt = (along: number): [x: number, y: number] => {
    const fromMiddle = 2 * along - 1;
    return [-6 + (glyphRight + 12) * along, middleY + (edgeY - middleY) * fromMiddle * fromMiddle];
  };
  const curve = Array.from({ length: steps + 1 }, (_, index) => {
    const [x, y] = pointAt(index / steps);
    return `${roundTo(x)} ${roundTo(y)}`;
  });
  const stitches = Array.from({ length: steps - 1 }, (_, index) => {
    const along = (index + 1) / steps;
    const [x, y] = pointAt(along);
    const [nextX, nextY] = pointAt(along + 0.01);
    const length = Math.hypot(nextX - x, nextY - y);
    const forwardX = (nextX - x) / length;
    const forwardY = (nextY - y) / length;
    const end = (side: number): string =>
      `${roundTo(x - 4 * forwardX + side * forwardY)} ${roundTo(y - 4 * forwardY - side * forwardX)}`;
    return `M${end(5.4)}L${roundTo(x)} ${roundTo(y)}L${end(-5.4)}`;
  });
  return [line(`M${curve.join("L")}`, 3.6, STITCH_RED), fill(stitches.join(""), STITCH_RED)];
};

/** The letter is stitched like a baseball. */
export const stitchedLetter: LetterObject = {
  letterBox: [7, 6, 86, 88],
  letterStyle: (_colors, { glyphRight }) => ({
    marks: [seam(glyphRight, -78, -52), seam(glyphRight, 0, -26)],
  }),
};

export const spade: LetterObject = {
  letterBox: [8, 6, 84, 88],
  inFront: (colors, letter) =>
    place(
      { ...pocketOf(letter), scale: letter.hole ? 0.86 : 1 },
      outlined(
        "M0 -22C6 -12 19 -7 19 4 19 14 8 16 3.4 10 4 16 6 19 9 21H-9C-6 19-4 16-3.4 10-8 16-19 14-19 4-19 -7-6 -12 0 -22Z",
        colors.object,
      ),
    ),
};

export const whistle: LetterObject = {
  letterBox: [8, 6, 80, 80],
  inFront: (colors) =>
    place({ x: 63, y: 74, turn: -8 }, [
      // The cord, thickest in the middle.
      fill("M-8 -10C-22 -30 -30 -44 -40 -50", CREAM),
      outlined("M-12 -14H24V-4H12C15 12 5 20 -6 20-22 20-27 0 -12 -14Z", colors.object),
      fill(circle(-5, 4, 5.6), colors.outline),
    ]),
};
