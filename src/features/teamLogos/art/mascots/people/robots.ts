import { drawCap } from "../parts/cap";
import { drawBall } from "../parts/gear";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval, roundedBox } from "../pen/Pen";
import type { Drawing } from "../types";

export const robotGuard: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline("44,-12! 56,-12! 54,8! 46,8!", colors.ink, 0);
  pen.outline(oval(50, -14, 6), colors.accent);
  pen.bothSides(() => pen.outline("80,36! 92,34! 96,40! 96,64! 92,70! 80,68!", colors.accent));

  const head = mirrored("50,4! 68,4! 84,20! 84,72! 70,94! 50,94!");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 34,0! 30,100! 0,100!", colors.mainShade);
    pen.fill("50,0! 60,0! 60,28! 40,28! 40,0!", colors.mainLight);
  });

  const visor = "20,34! 50,42! 80,34! 82,54! 50,61! 18,54!";
  pen.inked(visor, colors.ink);
  pen.bothSides(() => pen.fill("55,49! 76,42! 74,51! 58,55!", colors.brighter));
  for (const y of [70, 77, 84]) {
    pen.line(`${36 + (y - 70) * 0.2},${y} ${64 - (y - 70) * 0.2},${y}`, 2.6);
  }
  pen.bothSides(() => pen.fill(oval(74, 24, 2.4), colors.ink));
};

export const robot: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.tube("50,4 50,-12", 3.4, colors.ink, 0);
  pen.outline(oval(50, -14, 6), colors.accent);
  pen.bothSides(() => pen.outline(oval(90, 50, 8, 13), colors.accent));

  const head = roundedBox({ left: 10, top: 8, right: 90, bottom: 90, radius: 12 });
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("8,4! 26,4! 26,94! 8,94!", colors.mainShade));
  pen.bothSides(() => {
    pen.inked(oval(67, 38, 13), colors.cream);
    pen.fill(oval(65, 39, 5.6), colors.ink);
    pen.fill(oval(67, 37, 1.8), colors.cream);
    pen.brush("52,22 66,20 82,16", 5);
  });
  drawMouth(pen, "grit", { x: 50, y: 70, scale: 1.7 });
  drawCap(pen, {
    x: 49,
    y: 12,
    scale: 0.86,
    turn: -7,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};

export const drone: Drawing = (pen) => {
  const { colors } = pen;
  for (const side of [-1, 1]) {
    pen.place({ x: 50, y: 44, stretch: side }, () => {
      pen.tube("22,-4 46,-20", 6, colors.mainShade);
      pen.outline("40,-34! 52,-34! 52,-14! 40,-14!", colors.accent);
      pen.outline(oval(46, -38, 27, 4.6), colors.cream);
      pen.tube("16,28 28,44 36,44", 4, colors.accent);
    });
  }

  const body = mirrored("50,12 72,18 86,38 80,62 64,74 50,76");
  pen.outline(body, colors.main);
  pen.inside(body, () => pen.fill("0,0! 34,8! 24,36 34,66 50,80! 0,80!", colors.mainShade));
  pen.inked(oval(50, 44, 20), colors.ink);
  pen.inked(oval(50, 44, 14.6), colors.brighter === colors.main ? colors.cream : colors.brighter);
  pen.fill(oval(51, 44, 7), colors.ink);
  pen.fill(oval(54, 40.6, 2.6), colors.cream);
  pen.inked("26,20! 50,33 74,20! 80,32! 62,38 50,40 38,38 20,32!", colors.main);
  if (!pen.small) {
    drawBall(pen, { x: 50, y: 92, radius: 11 });
  }
};
