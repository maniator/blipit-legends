import { drawFace } from "../parts/face";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const pioneer: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.tube("84,34 98,50 94,72 100,84", 13, colors.accent);
  if (!pen.small) {
    for (const stripe of ["88,50 102,48", "88,62 100,64", "92,76 104,72"]) {
      pen.line(stripe, 3.4, colors.ink);
    }
  }
  drawFace(pen, look);
  pen.outline(
    "20,52! 28,66 40,63 50,67 60,63 72,66 80,52! 86,72 76,80! 78,92 66,92! 62,104 50,100! 38,106 34,93! 22,93 24,80! 14,72",
    colors.mainShade,
  );
  pen.inked(mirrored("50,73 62,72! 58,81 50,83"), colors.ink);
  pen.fill(mirrored("50,72 60,71! 58,76 50,77"), colors.cream);

  const hat =
    "14,36! 10,14 24,-4 50,-10 76,-4 90,14 86,36! 76,32! 70,38! 62,31! 54,37! 46,31! 38,38! 30,32! 24,38!";
  pen.outline(hat, colors.main);
  pen.inside(hat, () => pen.fill("0,-10! 34,-10! 22,12 24,44! 0,44!", colors.mainShade));
  if (pen.small) return;
  for (const tuft of [
    "28,2 26,10 28,16",
    "42,-2 40,6 42,12",
    "58,0 58,8 61,14",
    "72,2 72,10 75,16",
    "20,18 20,24 23,29",
    "36,16 35,22 38,27",
    "52,18 51,24 54,29",
    "66,18 67,24 70,28",
    "80,16 80,22 81,28",
  ]) {
    pen.brush(tuft, 2.8);
  }
};

export const ranger: Drawing = (pen, look) => {
  const { colors } = pen;
  drawFace(pen, look, { y: 50 });
  pen.outline(
    "50,69! 60,64 72,69 78,80! 64,78 50,74! 36,78 22,80! 28,69 40,64",
    colors.accent === colors.cream ? colors.mainShade : colors.accent,
  );
  pen.brush("42,84 50,86 58,84", 2.6);

  const crown = "26,24! 28,2 38,-10 46,-6! 50,-2! 54,-6! 62,-10 72,2 74,24!";
  pen.outline(crown, colors.main);
  pen.inside(crown, () => pen.fill("20,-12! 40,-12! 36,30! 20,30!", colors.mainShade));
  pen.brush("50,-3 48,4 50,12", 2.6);
  pen.outline("25,16! 50,20 75,16! 76,26! 50,30 24,26!", colors.accent);

  const brim = "-4,32 16,24! 50,29 84,24! 104,32 84,40 50,42 16,40";
  pen.outline(brim, colors.main);
  pen.inside(brim, () => pen.fill("-6,34 50,38 106,34! 106,50! -6,50!", colors.mainShade));
  pen.inked(
    "50,17! 53,23! 59,23! 54.6,27! 56,33! 50,29.6! 44,33! 45.4,27! 41,23! 47,23!",
    colors.gold,
  );
};

export const miner: Drawing = (pen, look) => {
  const { colors } = pen;
  drawFace(pen, look);
  pen.outline(
    "18,54! 30,66 50,64 70,66 82,54! 88,76 70,96 50,100 30,96 12,76",
    colors.accent === colors.cream ? colors.mainShade : colors.accent,
  );
  drawMouth(pen, "grin", { x: 50, y: 76, scale: 0.9 });

  const helmet = "12,32! 16,8 34,-6 50,-8 66,-6 84,8 88,32! 50,26";
  pen.outline(helmet, colors.main);
  pen.outline("6,33 14,26! 50,20 86,26! 94,33 86,40 50,34 14,40", colors.mainLight);
  pen.outline(oval(50, 8, 11), colors.cream);
  pen.inked(oval(50, 8, 6.6), colors.gold);
};
