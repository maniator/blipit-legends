import { drawEyes } from "../parts/eyes";
import { drawFace } from "../parts/face";
import { drawBall } from "../parts/gear";
import { drawLetter } from "../parts/letter";
import { drawMouth } from "../parts/mouths";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const pilot: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    pen.outline(
      "20,86! 50,96 80,86! 106,96 118,110! 92,106 76,110 50,108 20,108 26,96!",
      colors.accent,
    );
  }
  drawFace(pen, look, { ears: false, y: 52 });

  const helmet =
    "50,2 72,6 86,22 88,48 84,78! 74,86! 72,60! 74,38 50,32 26,38 28,60! 26,86! 16,78! 12,48 14,22 28,6";
  pen.outline(helmet, colors.main);
  pen.inside(helmet, () => pen.fill("0,0! 34,0! 22,22 20,50 28,90! 0,90!", colors.mainShade));
  pen.brush("50,4 50,12 50,22", 2.4);
  pen.bothSides(() => pen.outline(oval(82, 56, 8, 10), colors.accent));
  pen.outline("12,18! 50,12 88,18! 88,30! 50,26 12,30!", colors.ink, 0);
  pen.bothSides(() => {
    const goggle = oval(66, 22, 14, 12);
    pen.outline(goggle, colors.accent);

    const lens = oval(66, 22, 9.6, 8);
    pen.inked(lens, colors.cream);
    pen.inside(lens, () => pen.fill("56,30! 72,10! 80,10! 80,34!", colors.creamShade));
  });
  drawMouth(pen, "grin", { x: 50, y: 75 });
};

export const astronaut: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.bothSides(() => pen.outline("76,34! 89,36 91,50 89,62 76,64!", colors.accent));
  if (!pen.small) {
    const suit = mirrored("50,80 72,80! 88,92 92,108! 50,110");
    pen.outline(suit, colors.cream);
    pen.inside(suit, () => pen.fill("0,70! 34,80! 24,110! 0,110!", colors.creamShade));
    pen.outline(mirrored("50,82 72,80! 76,88! 50,92"), colors.main);
    pen.inked(oval(50, 101, 6), colors.accent);
    if (look.letter) {
      drawLetter(pen, look.letter, {
        x: 50,
        y: 101,
        height: 7.4,
        fill: lightnessOf(colors.accent) > 0.6 ? colors.ink : colors.cream,
      });
    }
  }

  const helmet = mirrored("50,6 70,10 84,28 86,50 80,72 66,84 50,86");
  pen.outline(helmet, colors.cream);
  pen.inside(helmet, () =>
    pen.fill("0,0! 36,4! 22,22 20,50 30,80 40,90! 0,90!", colors.creamShade),
  );
  pen.inked("45,4! 55,4! 56,24! 44,24!", colors.main);

  const visor = mirrored("50,24 66,25 77,36 78,54 70,71 50,76");
  pen.inked(visor, colors.main, 1.3);
  pen.inside(visor, () => {
    pen.fill("20,20! 34,24! 25,40 28,62 44,80! 20,80!", colors.mainShade);
    if (!pen.small) {
      pen.fill("62,28 70,32 74,41 71,42 67,35 61,31", colors.mainLight);
    }
  });
  drawEyes(pen, { x: 50, y: 46, scale: 1.02, skin: colors.main, look: [1, 0] });
  drawMouth(pen, "grin", { x: 50, y: 62, scale: 0.95 });
  if (!pen.small) {
    pen.outline("86,30! 85,14! 88,14! 89,31!", colors.ink);
    drawBall(pen, { x: 87, y: 10, radius: 7 });
  }
};

export const pirate: Drawing = (pen, look) => {
  const { colors } = pen;
  drawFace(pen, look);
  pen.fill("18,40! 40,38! 39,54 30,58 22,52!", colors.ink);
  drawMouth(pen, "grin", { x: 50, y: 74 });
  pen.outline("16,36! 14,16 30,0 52,-4 74,2 86,18 84,36! 50,28", colors.main);
  if (!pen.small) {
    for (const [x, y] of [
      [28, 18],
      [42, 8],
      [60, 10],
      [74, 22],
      [50, 20],
    ]) {
      pen.fill(oval(x, y, 3), colors.cream);
    }
  }
  pen.outline("84,30! 100,24 108,34! 94,38! 104,50! 88,46!", colors.accent);
  pen.outline("15,30! 50,23 85,30! 84,39! 50,31 16,39!", colors.accent);
};
