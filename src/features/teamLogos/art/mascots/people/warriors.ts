import { drawFace } from "../parts/face";
import { drawBat } from "../parts/gear";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const knight: Drawing = (pen) => {
  const { colors } = pen;
  if (!pen.small) {
    drawBat(pen, { x: 14, y: 94, length: 104, turn: 42 });
    drawBat(pen, { x: 86, y: 94, length: 104, turn: -42 });
  }
  pen.outline(
    "48,22! 40,8 50,-6 68,-12 88,-4 98,14! 88,12! 92,24! 80,18! 80,29! 66,18 54,23!",
    colors.accent,
  );
  if (!pen.small) {
    pen.brush("54,12 66,2 82,4", 2.6, colors.accentShade);
    pen.brush("58,17 70,10 80,14", 2.2, colors.accentShade);
  }

  const helmet = mirrored("50,14 66,18 77,32 78,56 72,76 50,95!");
  pen.outline(helmet, colors.main);
  pen.inside(helmet, () => {
    pen.fill("0,0! 40,0! 32,30 34,60 50,96! 0,96!", colors.mainShade);
    pen.fill("68,18! 76,30 77,54 70,74! 72,54 72,34!", colors.mainLight);
  });

  const visor = "19,40! 34,43 50,47 66,43 81,40! 80,54 66,58 58,62! 50,54! 42,62! 34,58 20,54!";
  pen.outline(visor, colors.ink);
  pen.bothSides(() => {
    pen.fill("56,51! 64,47.6 75,45.6! 72,53 63,55", colors.cream);
    pen.fill(oval(64.4, 50.8, 2.6, 3), colors.ink);
    pen.fill("55,49! 77,42! 77,46! 56,52!", colors.ink);
  });
  pen.inked("46.6,13! 53.4,13! 54,44 50,48 46,44!", colors.accent);
  pen.line("50,60 50,92", 2.4);
  pen.bothSides(() => {
    for (const [x, y] of [
      [57, 68],
      [64, 66],
      [57, 76],
      [64, 74],
      [56, 84],
    ]) {
      pen.fill(oval(x, y, pen.small ? 2 : 1.7, 2), colors.ink);
    }
    pen.inked(oval(77, 42, 3.4), colors.accent);
  });
};

export const viking: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const horn = "76,24! 92,22 100,8 98,-12! 114,4 114,26 98,42 78,42!";
    pen.outline(horn, colors.cream);
    pen.inside(horn, () =>
      pen.fill("74,46! 94,36 108,18 108,0! 124,0! 120,50!", colors.creamShade),
    );
  });

  const beard =
    "18,50! 30,62 50,64 70,62 82,50! 88,70 78,84! 72,90! 68,112! 58,96! 50,106! 42,96! 32,112! 28,90! 22,84! 12,70";
  drawFace(pen, look, { ears: false });
  pen.outline(beard, colors.accent);
  pen.inked(
    "50,62! 60,58 72,62 80,58! 78,70 64,74 50,68! 36,74 22,70 20,58! 28,62 40,58",
    colors.accentLight,
  );
  pen.inked(mirrored("50,76 60,75! 57,83 50,84"), colors.ink);
  pen.fill(mirrored("50,75 59,74! 57,78 50,79"), colors.cream);
  if (!pen.small) {
    pen.bothSides(() => pen.tube("64,97 74,97", 3, colors.main));
  }

  const helmet = "14,36! 14,12 30,-6 50,-10 70,-6 86,12 86,36! 50,30";
  pen.outline(helmet, colors.main);
  pen.inside(helmet, () => pen.fill("0,-12! 34,-12! 24,10 26,44! 0,44!", colors.mainShade));
  pen.outline("12,28! 50,22 88,28! 87,40! 50,34 13,40!", colors.mainLight);
  pen.outline("45,-9! 55,-9! 56,34! 50,54! 44,34!", colors.mainLight);
  pen.bothSides(() => pen.fill(oval(74, 31, 2.2), colors.ink));
};

export const lancer: Drawing = (pen) => {
  const { colors } = pen;
  if (!pen.small) {
    pen.place({ x: 6, y: 104, turn: 38 }, () => {
      pen.outline("-3,0! 3,0! 2,-128! 0,-138! -2,-128!", colors.cream);
      pen.outline("2,-122! 34,-114! 22,-106! 34,-96! 2,-94!", colors.accent);
    });
  }
  pen.outline("52,14! 40,0 20,-6 0,4! 12,8 0,20! 16,20 8,34! 26,28 44,28!", colors.accent);

  const helmet = "22,60 22,36 34,18 54,12 74,18 86,32! 104,48! 92,60! 84,84! 60,96 34,92! 26,84";
  pen.outline(helmet, colors.main);
  pen.inside(helmet, () => pen.fill("10,0! 42,0! 34,40 36,70 56,100! 10,100!", colors.mainShade));
  pen.fill("50,40! 88,36! 97,45! 86,50 52,52!", colors.ink);
  pen.fill("66,44.6! 82,40! 80,47! 70,49!", colors.cream);
  pen.fill(oval(76, 44.6, 2.4), colors.ink);
  pen.inked(oval(42, 48, 6), colors.accent);
  for (const [x, y] of [
    [62, 64],
    [72, 64],
    [82, 63],
    [64, 74],
    [74, 74],
  ]) {
    pen.fill(
      `${x - 1.6},${y - 3}! ${x + 1.6},${y - 3}! ${x + 1.6},${y + 3}! ${x - 1.6},${y + 3}!`,
      colors.ink,
    );
  }
  pen.brush("28,80 54,86 86,78", 2.6);
};

/** A bronze helmet with a tall crest. */
export const titan: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline("30,16! 20,-4 28,-22! 40,-28 60,-28 72,-22! 80,-4 70,16!", colors.accent);
  if (!pen.small) {
    for (const x of [36, 45, 55, 64]) {
      pen.line(`${50 + (x - 50) * 0.8},14 ${x},-20`, 2.2);
    }
  }
  pen.fill(mirrored("50,30 72,34! 68,92! 50,96"), colors.ink);
  pen.fill(mirrored("50,40 72,40! 64,84! 50,88"), colors.ink);

  const helmet =
    "50,4 72,10 86,28 88,52 84,82 70,104! 60,92! 60,64! 82,50! 76,42 58,46! 55,70! 50,76! 45,70! 42,46! 24,42 18,50! 40,64! 40,92! 30,104! 16,82 12,52 14,28 28,10";
  pen.outline(helmet, colors.main);
  pen.inside(helmet, () => {
    pen.fill("0,0! 36,0! 26,26 26,60 34,110! 0,110!", colors.mainShade);
    pen.fill("50,4! 56,20 55,60 50,74!", colors.mainLight);
  });
  pen.bothSides(() => {
    pen.fill("59,52! 74,46! 74,52 64,57!", colors.cream);
    pen.fill(oval(66, 51.4, 2.6), colors.ink);
    pen.brush("60,40 72,34 82,38", 2.6);
  });
  pen.bothSides(() => {
    pen.fill(oval(78, 72, 2), colors.ink);
    pen.fill(oval(74, 86, 2), colors.ink);
  });
};
