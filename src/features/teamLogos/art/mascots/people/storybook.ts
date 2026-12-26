import { drawCap } from "../parts/cap";
import { drawEyes } from "../parts/eyes";
import { drawFace } from "../parts/face";
import { drawLetter } from "../parts/letter";
import { drawMouth } from "../parts/mouths";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const giant: Drawing = (pen, look) => {
  const { colors } = pen;
  const face = mirrored("50,14 66,16 74,30 76,46 92,62 92,84 74,98 50,100");
  const skin = colors.main;
  const skinShade = colors.mainShade;
  pen.bothSides(() => pen.outline(oval(77, 40, 8, 10), skin));
  pen.outline(face, skin);
  pen.inside(face, () => pen.fill("0,0! 38,0! 30,30 22,56 14,80 36,104! 0,104!", skinShade));
  drawEyes(pen, { x: 50, y: 38, scale: 1.05, skin, gap: 9.4 });
  pen.inked("50,40 58,47 61,54 53,59 44,58 40,53", skin);
  pen.fill("16,66 30,60 50,63 70,60 84,66 84,84 68,94 50,95 32,94 16,84", colors.mainLight);

  const mouth = "22,70! 50,66 78,70! 72,82 50,84 28,82";
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    for (const x of [30, 42, 54, 66]) {
      pen.fill(`${x},74! ${x + 10},74! ${x + 10},88! ${x},88!`, colors.cream);
    }
  });
  pen.inked("33,75! 33,62! 41,62! 41,75!", colors.cream);
  pen.inked("59,75! 59,62! 67,62! 67,75!", colors.cream);
  drawCap(pen, {
    x: 49,
    y: 18,
    scale: 0.82,
    turn: -8,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};

export const wizard: Drawing = (pen, look) => {
  const { colors } = pen;
  drawFace(pen, look, { ears: false });
  pen.outline(
    "50,66! 62,60 78,66 86,56! 90,74 78,90 66,96 50,120! 34,96 22,90 10,74 14,56! 22,66 38,60",
    colors.cream,
  );
  pen.inked(mirrored("50,73 58,73! 55,79 50,80"), colors.ink);
  pen.outline("16,34! 28,4 40,-20 66,-40! 78,-30! 66,-24 70,2 84,34!", colors.main);
  for (const [x, y] of [
    [44, 2],
    [62, 14],
    [56, -16],
  ]) {
    pen.fill(
      `${x},${y - 6}! ${x + 2},${y - 1.6}! ${x + 6},${y}! ${x + 2},${y + 1.6}! ${x},${y + 6}! ${x - 2},${y + 1.6}! ${x - 6},${y}! ${x - 2},${y - 1.6}!`,
      colors.accent,
    );
  }
  pen.outline("2,36 16,27! 50,32 84,27! 98,36 82,43 50,44 18,43", colors.accent);
};

/** An old-time player with a big moustache. */
export const oldTimer: Drawing = (pen, look) => {
  const { colors } = pen;
  drawFace(pen, look, { mood: "sly" });
  pen.outline(
    "50,66! 60,60 72,66 82,62 86,54! 92,64 84,76 68,79 50,73! 32,79 16,76 8,64 14,54! 18,62 28,66 40,60",
    colors.ink,
    0,
  );
  pen.fill(
    "50,67! 60,63 72,69 81,66 80,71 68,75 50,70! 34,75 22,72 18,66 28,69 40,63",
    colors.doughShade,
  );
  pen.brush("44,81 50,82.6 57,80.6", 2.4);

  const crown = "18,34! 20,2! 50,-5 80,2! 82,34! 50,28";
  pen.outline(crown, colors.main);
  pen.inside(crown, () => {
    for (const y of [7, 16]) {
      pen.line(`14,${y + 5} 50,${y - 2} 86,${y + 5}`, 3.2, colors.accent);
    }
    pen.fill("10,-8! 30,-8! 30,40! 10,40!", colors.mainShade);
  });
  pen.outline("14,32! 50,23 86,32! 82,42 50,35 18,42", colors.accent);
  if (look.letter) {
    pen.inked(oval(50, 13, 9.6), colors.cream);
    drawLetter(pen, look.letter, {
      x: 50,
      y: 13,
      height: 11.6,
      fill: lightnessOf(colors.main) < 0.7 ? colors.main : colors.ink,
    });
  }
};

/** A red-hot head blowing steam. */
export const hothead: Drawing = (pen) => {
  const { colors } = pen;
  const hair =
    "20,40! 8,26! 20,22! 14,2! 32,10! 36,-14! 50,2! 62,-16! 68,8! 86,-2! 80,20! 94,24! 80,42!";
  pen.outline(hair, colors.accent);
  if (!pen.small) {
    pen.bothSides(() => {
      pen.outline("82,50! 98,42! 98,58!", colors.ink, 0);
      pen.merge(
        [oval(104, 46, 7), oval(114, 40, 8), oval(114, 54, 6), oval(124, 46, 6)],
        colors.cream,
      );
    });
  }

  const head = mirrored("50,16 70,20 82,36 82,58 88,74 74,92 50,96");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 34,0! 26,34 24,64 40,100! 0,100!", colors.mainShade));
  pen.inked("50,28! 60,20 78,28! 68,10 50,14 32,10 22,28! 40,20", colors.accent);
  drawEyes(pen, { x: 50, y: 44, scale: 1.35 });
  drawMouth(pen, "grit", { x: 50, y: 72, scale: 1.9 });
  if (!pen.small) {
    pen.brush("66,24 72,28 70,34", 2.4);
    pen.brush("74,24 72,29 78,32", 2.4);
  }
};
