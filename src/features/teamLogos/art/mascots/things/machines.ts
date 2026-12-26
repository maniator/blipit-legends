import { drawEyes, drawGlare } from "../parts/eyes";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

/** A fighter from the front, with shark teeth. */
export const jet: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const wing = "62,50! 122,70! 122,80! 66,76!";
    pen.outline(wing, colors.main);
    pen.inside(wing, () => pen.fill("60,68! 122,74! 122,86! 60,86!", colors.accent));
    pen.outline("60,30! 78,-4! 86,-4! 74,46!", colors.mainShade);
    if (!pen.small) {
      pen.outline("96,76! 104,78! 104,92! 100,98! 96,92!", colors.cream);
    }
  });

  const nose = mirrored("50,8 62,16 72,38 78,62 70,84 50,92");
  pen.outline(nose, colors.main);
  pen.inside(nose, () => pen.fill("0,0! 38,0! 32,36 34,76 50,96! 0,96!", colors.mainShade));
  pen.inked(mirrored("50,14 58,20 62,36 50,40"), colors.accentLight);
  pen.fill("44,18 48,18 46,32 41,33", colors.cream);
  pen.bothSides(() => {
    drawGlare(pen, { x: 54, y: 52 });
    pen.brush("52,48 62,42 74,40", 4);
  });

  const mouth = mirrored("50,64 64,65 75,60! 70,80 50,87");
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    for (const x of [30, 40, 50, 60, 70]) {
      pen.fill(`${x - 5},58! ${x + 5},58! ${x},73!`, colors.cream);
      pen.fill(`${x},90! ${x + 10},90! ${x + 5},76!`, colors.cream);
    }
  });
};

export const rayGun: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ turn: -14, pivotX: 50, pivotY: 50 }, () => {
    pen.outline("34,58! 56,58! 52,78 58,104! 28,104! 28,80!", colors.accent);
    pen.tube("56,70 68,76 70,62", 4, colors.accent);

    const barrel = "6,20! 40,16 74,24 84,34! 84,48! 72,58 40,66 6,62! -4,42";
    pen.outline("-14,24! 4,30! 4,52! -14,58!", colors.accent);
    pen.outline(barrel, colors.main);
    pen.inside(barrel, () => pen.fill("-6,50 36,54 84,44! 84,70! -6,70!", colors.mainShade));
    for (const [x, half] of [
      [88, 17],
      [97, 13],
    ]) {
      pen.outline(
        `${x - 3},${41 - half}! ${x + 3},${41 - half}! ${x + 3},${41 + half}! ${x - 3},${41 + half}!`,
        colors.accent,
      );
    }
    pen.outline(oval(106, 41, 6), colors.cream);
    if (!pen.small) {
      pen.outline("116,37! 138,30! 132,40! 146,42! 116,46!", colors.accent);
      pen.outline("28,17! 36,2! 50,18!", colors.accent);
    }
    drawEyes(pen, { x: 46, y: 37, scale: 1.15 });
    drawMouth(pen, "grin", { x: 46, y: 54, scale: 0.85 });
  });
};
