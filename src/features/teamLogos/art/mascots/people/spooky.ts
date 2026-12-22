import { drawCap } from "../parts/cap";
import { drawBat } from "../parts/gear";
import { drawGlove } from "../parts/limbs";
import { drawMouth } from "../parts/mouths";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const ghost: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    drawBat(pen, { x: 87, y: 74, length: 72, turn: 16 });
  }

  const wavySheet =
    "50,6 66,10 76,26 78,42! 88,40 95,48 92,58 82,64 78,66! 77,78 82,90 96,98! 76,104 58,100 48,107! 40,99 30,104! 27,92 16,95! 22,80 22,66! 12,62 4,52 6,42 14,42 22,48! 23,28 34,10";
  const plainSheet =
    "50,6 68,10 80,28 82,50 80,70 86,90! 74,84 66,94! 58,85 50,95! 42,85 34,94! 26,84 14,90! 20,70 18,50 20,28 32,10";
  const sheet = pen.small ? plainSheet : wavySheet;
  pen.outline(sheet, colors.main);
  pen.inside(sheet, () =>
    pen.fill("0,0! 40,0! 29,24 30,60 34,84 40,112! 0,112!", colors.mainShade),
  );
  pen.bothSides(() => {
    const eye = "54,45! 60,34 71,28! 74,40 68,50 58,51";
    pen.fill(eye, colors.ink);
    pen.inside(eye, () => {
      pen.fill(oval(64, 43, 4.6, 5.4), colors.cream);
      pen.fill(oval(63, 43.4, 2.2, 2.8), colors.ink);
    });
    pen.brush("53,36 61,29 73,22", 4.4);
  });

  const mouth = "30,58! 40,62 50,63 60,62 71,56! 69,70 60,80 48,81 36,74";
  pen.fill(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill("28,56! 72,54! 67,64! 63,69! 60,64! 55,65! 50,65! 44,65! 41,70! 37,63!", colors.cream);
    pen.fill(oval(52, 81, 11, 6), colors.tongue);
  });
  if (!pen.small) {
    drawGlove(pen, { x: 90, y: 66, hand: "fist", turn: 6, scale: 1.05 });
    pen.line("8,50 13,51", 1.6);
    pen.line("7,55 12,55.6", 1.6);
  }
  drawCap(pen, {
    x: 50,
    y: 17,
    scale: pen.small ? 0.9 : 0.86,
    turn: -9,
    crown: colors.accent,
    brim: lightnessOf(colors.accent) > 0.75 ? colors.mainShade : colors.cream,
    letter: look.letter,
  });
};

export const alien: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.tube("60,10 68,-6 76,-12", 3.4, colors.main);
    pen.outline(oval(77, -13, 5), colors.accent);
  });

  const head = mirrored("50,4 72,10 88,32 84,56 68,82 50,92");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 34,0! 20,34 34,72 50,96! 0,96!", colors.mainShade));
  pen.bothSides(() => {
    pen.fill("54,56 56,42 72,34 82,38 78,54 66,62", colors.ink);
    pen.fill(oval(74, 42, 3.4, 2.6), colors.cream);
  });
  drawMouth(pen, "smirk", { x: 50, y: 74, scale: 0.9 });
  drawCap(pen, {
    x: 49,
    y: 14,
    scale: 0.9,
    turn: -8,
    crown: colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};
