import { drawEyes } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { drawLetter } from "../parts/letter";
import { drawMouth } from "../parts/mouths";
import { lightnessOf } from "../pen/color";
import { mirrored, oval, roundedBox } from "../pen/Pen";
import type { Drawing } from "../types";

/** A badge with a ring of keys. */
export const shield: Drawing = (pen) => {
  const { colors } = pen;
  const shieldShape = mirrored("50,2! 62,10 78,12 90,8! 94,40 84,76 50,104!");
  pen.outline(shieldShape, colors.main);
  pen.inside(shieldShape, () =>
    pen.fill("0,0! 30,0! 22,40 30,74 50,108! 0,108!", colors.mainShade),
  );

  const panel = mirrored("50,14! 64,20 80,21! 82,42 74,70 50,91!");
  pen.inked(panel, colors.cream);
  pen.inside(panel, () => pen.fill("0,10! 100,10! 100,32! 50,28 0,32!", colors.accent));

  const star =
    "50,13! 52.6,18.6! 59,19! 54,23! 55.6,29! 50,25.6! 44.4,29! 46,23! 41,19! 47.4,18.6!";
  pen.fill(star, lightnessOf(colors.accent) > 0.7 ? colors.ink : colors.cream);
  drawEyes(pen, { x: 50, y: 46, scale: 1.2, skin: colors.cream });
  drawMouth(pen, "grit", { x: 50, y: 65 });
  if (!pen.small) {
    pen.place({ x: 96, y: 62, turn: -12 }, () => {
      pen.tube("0,0 -9,8 -6,18 4,20 11,12 8,2 0,0", 3.6, colors.accent);
      pen.outline("-2,18! 4,18! 4,42! 10,42! 10,47! 4,47! 4,50! 10,50! 10,55! -2,55!", colors.gold);
    });
  }
};

export const ace: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ turn: 8, pivotX: 50, pivotY: 50 }, () => {
    const card = roundedBox({ left: 10, top: -6, right: 90, bottom: 106, radius: 9 });
    pen.outline(card, colors.cream);
    pen.inside(card, () =>
      pen.fill("8,-8! 20,-8! 20,96! 92,96! 92,110! 8,110!", colors.creamShade),
    );
    if (!pen.small) {
      drawLetter(pen, "A", { x: 25, y: 8, height: 16, fill: colors.main });
      pen.place({ x: 75, y: 92, turn: 180 }, () =>
        drawLetter(pen, "A", { x: 0, y: 0, height: 16, fill: colors.main }),
      );
    }

    const spade =
      "50,4! 60,20 82,38 84,58 72,70 57,66! 64,84! 36,84! 43,66! 28,70 16,58 18,38 40,20";
    pen.inked(spade, colors.main);
    pen.inside(spade, () =>
      pen.fill("50,0! 30,34 28,54 40,72! 40,90! 10,90! 10,30!", colors.mainShade),
    );
    drawEyes(pen, { x: 50, y: 44, scale: 1.08, mood: "sly" });
    drawMouth(pen, "smirk", { x: 50, y: 58, scale: 0.95 });
  });
};

/** A fist around a ball. */
export const fist: Drawing = (pen) => {
  const { colors } = pen;
  if (!pen.small) {
    for (const turn of [-62, -34, 34, 62]) {
      pen.place({ x: 50, y: 40, turn }, () => pen.outline("-4,-46! 0,-64! 4,-46!", colors.accent));
    }
  }
  drawBall(pen, { x: 50, y: 18, radius: 24, turn: 10 });
  pen.outline("32,78! 70,78! 74,116! 28,116!", colors.accent);

  const palm = "18,40 14,60 22,78 40,86 64,86 80,76 86,58 82,38! 50,34";
  pen.outline(palm, colors.main);
  pen.inside(palm, () => pen.fill("0,30! 24,30! 30,64 46,90! 0,90!", colors.mainShade));
  for (const x of [23, 41, 59, 77]) {
    pen.outline(
      `${x - 9},26 ${x - 6},18 ${x + 6},18 ${x + 9},26 ${x + 8.6},46 ${x},51 ${x - 8.6},46`,
      colors.main,
    );
  }
  pen.outline("84,56 92,40! 100,44 98,64 84,76! 70,74!", colors.main);
  drawEyes(pen, { x: 48, y: 60, scale: 0.98 });
  drawMouth(pen, "grit", { x: 48, y: 75, scale: 0.8 });
};

export const atom: Drawing = (pen) => {
  const { colors } = pen;
  const ring = (turn: number, color: string) =>
    pen.place({ x: 50, y: 50, turn }, () =>
      pen.tube("0,-19 34,-14 52,0 34,14 0,19 -34,14 -52,0 -34,-14 0,-19", 5, color),
    );
  ring(90, colors.accent);
  ring(30, colors.accentLight === colors.accent ? colors.mainShade : colors.accentLight);
  ring(-30, colors.accent);
  pen.outline(oval(50, 50, 29), colors.main);
  pen.fill("28,36 36,27 32,48 40,66 54,76 36,74 25,60", colors.mainShade);
  if (!pen.small) {
    for (const [x, y] of [
      [50, -2],
      [95, 76],
      [5, 76],
    ]) {
      drawBall(pen, { x, y, radius: 8, turn: 30 });
    }
  }
  drawEyes(pen, { x: 50, y: 45, scale: 1.16, mood: "odd" });
  drawMouth(pen, "grin", { x: 50, y: 61, scale: 1.05 });
};
