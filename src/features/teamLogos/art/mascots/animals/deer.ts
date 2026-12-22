import { drawCap } from "../parts/cap";
import { drawEyes, drawGlare } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { lightnessOf } from "../pen/color";
import { mirrored } from "../pen/Pen";
import type { Drawing } from "../types";

export const stag: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.merge(
      [
        { points: "58,22 68,8 72,-10 90,-28", width: 6 },
        { points: "70,2 86,-2 96,-14", width: 5.4 },
        { points: "72,-10 68,-22 72,-32", width: 5.4 },
        { points: "63,14 78,14 86,8", width: 5 },
      ],
      lightnessOf(colors.accent) > 0.6 ? colors.accent : colors.dough,
    );
    pen.outline("64,32! 76,20 96,18! 92,34 74,42!", colors.main);
    pen.fill("73,31! 82,24 90,22! 86,32 76,36!", colors.ink);
  });

  const head = mirrored("50,16 62,20 70,32 71,46 65,60 64,76 60,90 50,94");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 40,0! 36,30 40,56 42,98! 0,98!", colors.mainShade);
    pen.fill(mirrored("50,74 58,74 68,70! 68,98! 50,98"), colors.cream);
  });
  pen.fill(mirrored("50,24 54,34 53,60 50,68"), colors.mainLight);
  pen.bothSides(() => {
    drawGlare(pen, { x: 55, y: 43, scale: 0.95 });
    pen.brush("53,38 60,32 71,32", 4.2);
  });
  pen.inked(mirrored("50,72 60,72 62,77 56,84 50,85"), colors.ink);
  pen.line("42,89 50,88 58,89", 2);
};

/** The stag again, with a cap, and a ball between the antlers. */
export const buck: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    drawBall(pen, { x: 50, y: -17, radius: 13 });
  }
  stag(pen, look);
  drawCap(pen, {
    x: 49,
    y: 22,
    scale: 0.7,
    turn: -8,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
  });
};

export const moose: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const antler =
      "60,26! 68,16 76,14! 72,2 76,-8! 82,0 86,-14! 92,-2 98,-14! 102,0 110,-8! 110,8 118,4! 114,20 102,32 84,32 70,34!";
    pen.outline(antler, lightnessOf(colors.accent) > 0.6 ? colors.accent : colors.dough);
    if (!pen.small) {
      pen.brush("76,24 92,18 104,10", 2.6);
    }
    pen.outline("64,38! 76,30 92,32! 86,44 70,46!", colors.main);
  });

  const head = mirrored("50,18 62,20 69,32 68,50 74,62 78,78 70,92 50,96");
  pen.outline(head, colors.main);
  pen.inside(head, () =>
    pen.fill("0,0! 40,0! 36,30 36,50 28,68 34,90 46,100! 0,100!", colors.mainShade),
  );

  const muzzle = mirrored("50,58 64,59 77,72 77,86 66,95 50,96");
  pen.inked(muzzle, colors.mainLight);
  pen.bothSides(() => pen.fill("58,72 63,67 69,71 68,78 61,79", colors.ink));
  pen.line("34,85 42,89.6 50,90 60,89 68,83", 2.6);
  pen.inked("52,90! 60,88.6! 60.6,95! 53,96!", colors.cream, 0.8);
  drawEyes(pen, { x: 50, y: 45, scale: 0.96, mood: "odd", look: [0, 1] });
  drawCap(pen, {
    x: 49,
    y: 24,
    scale: 0.74,
    turn: -8,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};
