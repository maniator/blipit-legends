import { drawLightningBolt } from "../parts/effects";
import { drawEyes } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { drawMouth } from "../parts/mouths";
import { oval, roundedBox } from "../pen/Pen";
import type { Drawing } from "../types";

export const anvil: Drawing = (pen) => {
  const { colors } = pen;
  const anvilShape =
    "-4,28! 24,26! 24,22! 100,22! 100,42! 84,46 72,54 72,68! 84,78 88,92! 14,92! 18,78 32,68! 32,58 16,52 0,42";
  pen.outline(anvilShape, colors.main);
  pen.inside(anvilShape, () => {
    pen.fill("-10,42! 100,42! 100,48! 60,54! 20,54! -10,46!", colors.mainShade);
    pen.fill("10,80! 90,80! 90,96! 10,96!", colors.mainShade);
    pen.fill("20,20! 104,20! 104,27! 20,27!", colors.mainLight);
  });
  drawEyes(pen, { x: 54, y: 42, scale: 1.24 });
  drawMouth(pen, "grit", { x: 53, y: 62, scale: 1.1 });
  if (!pen.small) {
    pen.place({ x: 20, y: 20, turn: -24 }, () => pen.outline("-3,0! 0,-16! 3,0!", colors.accent));
    pen.place({ x: 88, y: 16, turn: 26 }, () => pen.outline("-3,0! 0,-16! 3,0!", colors.accent));
    pen.place({ x: 54, y: 12 }, () => pen.outline("-3,0! 0,-18! 3,0!", colors.accent));
  }
};

export const hammer: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ turn: pen.small ? 0 : 16, pivotX: 50, pivotY: 50 }, () => {
    pen.outline("42,46! 58,46! 60,116! 56,120 44,120 40,116!", colors.dough);
    pen.fill("42,60! 47,60! 46,118! 42,117!", colors.doughShade);
    if (!pen.small) {
      pen.outline("40,92! 60,92! 60.6,117 56,120 44,120 40,117!", colors.accent);
    }

    const head = roundedBox({ left: 2, top: 2, right: 90, bottom: 56, radius: 5 });
    pen.outline(head, colors.main);
    pen.inside(head, () => {
      pen.fill("0,0! 20,0! 20,60! 0,60!", colors.mainShade);
      pen.fill("20,2! 92,2! 92,9! 20,9!", colors.mainLight);
    });
    pen.outline(roundedBox({ left: -10, top: -3, right: 9, bottom: 61, radius: 5 }), colors.accent);
    pen.outline(
      roundedBox({ left: 83, top: -3, right: 102, bottom: 61, radius: 5 }),
      colors.accent,
    );
    drawEyes(pen, { x: 48, y: 24, scale: 1.3 });
    drawMouth(pen, "grit", { x: 48, y: 43, scale: 1.2 });
  });
};

export const cannon: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ turn: -24, pivotX: 50, pivotY: 50 }, () => {
    const barrel = "6,30 0,48 8,68! 40,72 88,68! 88,28! 40,24";
    pen.outline(oval(-4, 49, 6), colors.accent);
    pen.outline(barrel, colors.main);
    pen.inside(barrel, () => pen.fill("-4,58! 40,62 92,58! 92,80! -4,80!", colors.mainShade));
    pen.outline("22,22! 30,22! 30,74! 22,74!", colors.accent);
    pen.outline(oval(92, 48, 11, 25), colors.accent);
    pen.fill(oval(94, 48, 7, 18), colors.ink);
    if (!pen.small) {
      pen.merge([oval(118, 34, 8), oval(114, 48, 9), oval(120, 60, 7)], colors.cream);
      drawBall(pen, { x: 134, y: 46, radius: 13 });
    }
    drawEyes(pen, { x: 58, y: 42, scale: 1.05 });
    drawMouth(pen, "grin", { x: 58, y: 59, scale: 0.85 });
  });
  pen.outline(oval(34, 82, 18), colors.dough);
  pen.inked(oval(34, 82, 11), colors.doughShade);
  for (const turn of [0, 60, 120]) {
    pen.place({ x: 34, y: 82, turn }, () => pen.line("0,-14 0,14", 3));
  }
  pen.inked(oval(34, 82, 4.6), colors.accent);
};

export const gear: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ x: 50, y: 50 }, () => {
    for (let tooth = 0; tooth < 8; tooth++) {
      pen.place({ turn: tooth * 45 }, () =>
        pen.outline("-9,-36! -7,-52! 7,-52! 9,-36!", colors.main),
      );
    }
    pen.outline(oval(0, 0, 41), colors.main);
    pen.fill("-28,-28 -12,-37 -26,-6 -14,26 8,38 -16,36 -36,14 -38,-8", colors.mainShade);
    pen.inked(oval(0, 0, 30), colors.cream);
  });
  if (!pen.small) {
    drawLightningBolt(pen, { x: 6, y: 16, scale: 1.1, turn: -30 });
    drawLightningBolt(pen, { x: 96, y: 84, scale: 1.1, turn: -30 });
  }
  drawEyes(pen, { x: 50, y: 44, scale: 1.2, skin: colors.cream });
  drawMouth(pen, "grit", { x: 50, y: 61, scale: 1.05 });
};

export const compass: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline(oval(50, -6, 7), colors.accent);
  pen.fill(oval(50, -6, 3), colors.ink);
  pen.outline("42,0! 58,0! 57,10! 43,10!", colors.accent);

  const rim = oval(50, 52, 46);
  pen.outline(rim, colors.main);
  pen.inside(rim, () => pen.fill("0,0! 30,0! 14,40 24,84 50,102! 0,102!", colors.mainShade));
  pen.inked(oval(50, 52, 35), colors.cream);
  for (const turn of [0, 90, 180, 270]) {
    pen.place({ x: 50, y: 52, turn }, () =>
      pen.inked("0,-44! 5,-32! 0,-28! -5,-32!", colors.accent, 0.8),
    );
  }
  if (!pen.small) {
    for (const turn of [45, 135, 225, 315]) {
      pen.place({ x: 50, y: 52, turn }, () => pen.line("0,-31 0,-27", 2.4));
    }
  }
  drawEyes(pen, { x: 50, y: 46, scale: 1.2, skin: colors.cream, look: [1, 0] });
  drawMouth(pen, "grin", { x: 50, y: 63 });
};
