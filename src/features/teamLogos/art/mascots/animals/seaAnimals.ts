import { drawCap } from "../parts/cap";
import { drawEyes, drawGlare, glowingIris } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

/** Leaping out of the water. */
export const marlin: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline("30,46! 26,22 40,2 58,-6! 56,6 66,8! 64,18 72,24! 68,34!", colors.accent);
  if (!pen.small) {
    pen.brush("56,2 48,16 46,34", 2.2);
    pen.brush("63,12 57,22 55,34", 2.2);
  }
  pen.outline("16,78! 2,70 -14,72! -4,82 -6,96 2,108! 10,98 22,90!", colors.accent);
  pen.outline("52,66! 50,80 40,92! 60,86 66,66!", colors.accent);

  const body =
    "124,-6! 96,14 86,22 90,34 82,50 62,66 40,76 18,86! 14,78! 22,60 38,42 60,26 80,14 100,4";
  pen.outline(body, colors.main);
  pen.inside(body, () => {
    pen.fill("90,24! 80,36 60,52 38,66 14,80! 18,96! 60,80! 96,50!", colors.cream);
    if (!pen.small) {
      for (const gill of [
        "62,28 64,36 62,42",
        "52,34 54,42 52,50",
        "42,42 44,50 42,57",
        "33,51 35,58 33,64",
      ]) {
        pen.brush(gill, 3, colors.mainShade);
      }
    }
  });
  pen.inked(oval(80, 24, 6), colors.cream);
  pen.fill(oval(82, 24.6, 3), colors.ink);
  pen.line("73,21 80,17.6 87,16", 3.4);
  pen.brush("90,33 82,36 74,34", 2.6);
  pen.brush("70,30 68,42 72,52", 2.4);
  if (!pen.small) {
    pen.merge([oval(84, 88, 7), oval(95, 84, 5), oval(74, 94, 5), oval(92, 93, 6)], colors.cream);
    drawBall(pen, { x: 104, y: 46, radius: 10 });
  }
};

export const shark: Drawing = (pen) => {
  const { colors } = pen;
  const head = "50,-6! 64,4 78,24 88,48 90,72 84,96! 62,104 38,104 16,96! 10,72 12,48 22,24 36,4";
  if (!pen.small) {
    pen.bothSides(() => pen.outline("84,60! 104,70 116,92! 98,92 84,94!", colors.main));
  }
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,-10! 46,-10! 30,20 24,50 24,80 34,110! 0,110!", colors.mainShade);
    pen.fill(mirrored("50,30 66,36 78,56 86,80! 86,110! 50,110"), colors.cream);
  });

  const mouth = mirrored("50,42 64,46 76,62 78,78 68,92 50,96");
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(50, 96, 20, 14), colors.tongue);
    pen.bothSides(() => {
      pen.fill("50,38! 57,40! 54,54! 50,56!", colors.cream);
      pen.fill("57,40! 66,46! 62,58!", colors.cream);
      pen.fill("66,46! 74,56! 68,64!", colors.cream);
      pen.fill("74,56! 80,68! 71,71!", colors.cream);
      pen.fill("50,100! 50,84! 54,86! 57,98!", colors.cream);
      pen.fill("57,98! 60,82! 66,94!", colors.cream);
      pen.fill("66,94! 68,77! 76,86!", colors.cream);
    });
  });
  pen.bothSides(() => {
    pen.place({ x: 62, y: 30, turn: 20 }, () =>
      drawGlare(pen, { x: 0, y: 0, scale: 0.95, iris: glowingIris(colors) }),
    );
    pen.fill("54,14 57,15 57,19 54,17", colors.ink);
    pen.brush("60,24 70,24 82,34", 4);
  });
  if (!pen.small) {
    pen.bothSides(() => pen.brush("88,62 84,70 85,80", 2.2));
  }
};

export const whale: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    pen.outline(
      "44,14! 40,-2 26,-8 20,0! 20,-18 40,-20 48,-8! 54,-22 74,-20 76,-2! 68,-10 56,-2 52,14!",
      colors.accentLight === colors.accent ? colors.cream : colors.accentLight,
    );
  }
  pen.outline(
    "92,60! 104,46 100,32 90,22! 104,22 110,30! 118,20 130,24! 122,34 120,56 100,82!",
    colors.main,
  );

  const body = "46,10 72,14 92,32 98,58 90,82 66,92 34,92 10,84 -2,62 2,34 20,15";
  pen.outline(body, colors.main);
  pen.inside(body, () => {
    pen.fill("-6,0! 26,0! 8,30 8,60 16,80 0,100!", colors.mainShade);

    const belly = "-6,62! 14,70 44,72 74,62 100,70! 90,110! -6,110!";
    pen.inked(belly, colors.cream);
    if (!pen.small) {
      for (const x of [20, 34, 48, 62]) {
        pen.line(`${x},76 ${x + 2},94`, 1.8, colors.creamShade);
      }
    }
  });
  drawEyes(pen, { x: 38, y: 40, scale: 1.25, gap: 10 });
  pen.brush("12,60 38,69 66,56", 3.6);
  pen.outline("70,76! 84,80 96,96! 78,98 64,90!", colors.mainShade);
  drawCap(pen, {
    x: 40,
    y: 16,
    scale: 0.9,
    turn: -6,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};
