import { drawCap } from "../parts/cap";
import { drawEyes, drawGlare, glowingIris } from "../parts/eyes";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";
import { drawSnout } from "./snout";

export const bear: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline(oval(81, 22, 12), colors.main);
    pen.fill(oval(80.6, 23, 6.4), colors.mainShade);
  });

  const head = mirrored("50,12 68,14 83,28 89,47 85,65 74,78 62,90 50,92");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 36,0! 20,24 18,50 30,74 46,96! 0,96!", colors.mainShade));
  pen.bothSides(() => {
    drawGlare(pen, { x: 56, y: 45, scale: 1.05, iris: glowingIris(colors) });
    pen.brush("53,39 63,34 78,32", 5);
  });
  drawSnout(pen, { y: 60, pads: colors.mainLight, stretch: 1.2 });
  if (!pen.small) {
    pen.bothSides(() => pen.brush("78,58 82,62 81,70", 2.4));
  }
};

export const grizzly: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("66,22! 74,10 88,8 94,20 88,32!", colors.main);
    pen.fill("74,20 82,14 88,20 84,28", colors.ink);
  });

  const head = mirrored(
    "50,10 60,14! 66,8! 74,20 84,30! 94,44! 88,50! 95,64! 85,66! 86,80! 74,78! 68,92! 58,90 50,96",
  );
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 36,0! 26,24 18,50 30,74 46,100! 0,100!", colors.mainShade));
  pen.fill("50,20! 57,30 54,44 50,48 46,44 43,30", colors.mainShade);
  pen.bothSides(() => {
    drawGlare(pen, { x: 56, y: 44, scale: 1.2, iris: glowingIris(colors) });
    pen.brush("51,40 62,34 82,27", 6.4);
  });
  drawSnout(pen, {
    y: 60,
    pads: colors.accentLight === colors.accent ? colors.accent : colors.cream,
    stretch: 1.28,
  });
  if (!pen.small) {
    pen.line("70,56 76,66", 1.8);
    pen.line("75,55 81,65", 1.8);
    pen.line("80,54 85,62", 1.8);
  }
};

export const cub: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline(oval(83, 32, 13), colors.main);
    pen.fill(oval(82.6, 33, 7), colors.mainLight);
  });

  const head = mirrored("50,16 70,18 86,34 91,56 82,76 66,86 50,88");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 34,0! 18,28 16,56 28,78 46,92! 0,92!", colors.mainShade));
  pen.inked(mirrored("50,54 64,54 74,64 70,78 50,83"), colors.cream);
  drawEyes(pen, { x: 50, y: 46, scale: 1.15, mood: "odd", gap: 12, look: [0, 1] });
  pen.inked(mirrored("50,55 57,55 60,58.6 55,64 50,65"), colors.ink);
  pen.line("50,64 50,69", 2);
  drawMouth(pen, "grin", { x: 50, y: 71, scale: 0.8 });
  drawCap(pen, {
    x: 49,
    y: 25,
    scale: 0.98,
    turn: -9,
    crown: colors.accent,
    brim: colors.cream === colors.accent ? colors.main : colors.cream,
    letter: look.letter,
  });
};
