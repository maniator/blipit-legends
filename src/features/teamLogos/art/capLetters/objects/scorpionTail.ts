import { outlined, outlinedLine } from "../art";
import type { LetterObject } from "../letterObject";

export const scorpionTail: LetterObject = {
  letterBox: [11, 28, 70, 68],
  inFront: (colors) => [
    outlinedLine("M20 88C64 98 94 84 92 54 90 32 76 22 62 24", 11, colors.object),
    outlined("M66 12C52 10 44 18 42 32 50 28 58 30 64 34 72 28 72 18 66 12Z", colors.object),
  ],
};
