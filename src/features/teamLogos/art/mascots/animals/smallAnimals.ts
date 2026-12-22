import { drawCap } from "../parts/cap";
import { drawEyes } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const otter: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    const body = mirrored("50,60 72,66 82,84 80,104! 50,106");
    pen.outline(body, colors.main);
    pen.inside(body, () => {
      pen.fill("0,55! 28,55! 26,80 28,110! 0,110!", colors.mainShade);
      pen.fill(mirrored("50,70 62,74 66,90 64,110! 50,110"), colors.cream);
    });
  }
  pen.bothSides(() => {
    pen.outline(oval(80, 24, 8, 8.6), colors.main);
    pen.fill(oval(80.4, 24.6, 4.2, 4.8), colors.ink);
  });

  const head = mirrored("50,9 66,11 79,22 84,38 88,52 82,66 68,73 50,75");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 32,0! 22,20 20,40 16,58 30,80! 0,80!", colors.mainShade);
    pen.fill(mirrored("50,50 58,43 72,45 90,52! 90,84! 50,84"), colors.cream);
    pen.fill("0,50! 14,50! 18,60 34,69 50,71 66,69 90,55! 90,90! 0,90!", colors.creamShade);
  });
  pen.bothSides(() => {
    const eyeball = oval(64, 34, 7, 7.8);
    pen.inked(eyeball, colors.cream);
    pen.fill(oval(62.4, 35, 4, 5), colors.ink);
    pen.fill(oval(63.8, 33, 1.4), colors.cream);
    pen.inside(eyeball, () => pen.fill("50,20! 80,20! 80,27! 50,33!", colors.main));
    pen.line("56,32 72,27.4", 2);
    pen.brush("55,26 64,21 75,19", 4.4);
  });
  pen.inked(mirrored("50,40 58,41 60,45 55,50.6 50,52"), colors.ink);
  pen.fill(oval(47.4, 43.4, 2.8, 1.3), colors.creamShade);

  const mouth = mirrored("50,57 58,59 68,56! 64,66 50,69");
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(50, 70, 9, 5), colors.tongue);
    pen.fill("43.6,55! 56.4,55! 55.6,63.6! 44.4,63.6!", colors.cream);
    pen.line("50,56 50,63", 1.2);
  });
  pen.brush("50,52 50,55 50,59", 2);
  if (!pen.small) {
    pen.bothSides(() => {
      for (const whisker of ["74,54 84,51 95,52", "74,58 84,58 94,62"]) {
        pen.tube(whisker, 1.4, colors.ink, 0);
      }
    });
    drawBall(pen, { x: 50, y: 90, radius: 13, turn: 15 });
    pen.bothSides(() => {
      const paw = "80,78! 84,90 74,97 60,95 57,89 63,86 72,87 74,80!";
      pen.outline(paw, colors.main);
      pen.line("61,90 65,91", 1.5);
      pen.line("62,94 66,94", 1.5);
    });
  }
  drawCap(pen, {
    x: 49,
    y: 17,
    scale: pen.small ? 0.82 : 0.86,
    turn: -7,
    crown: colors.accent,
    brim: colors.main,
    letter: look.letter,
  });
};

export const rabbit: Drawing = (pen) => {
  const { colors } = pen;
  for (const side of [-1, 1]) {
    pen.place({ x: 50 + side * 12, y: 26, turn: side === 1 ? 18 : -8 }, () => {
      pen.outline("-8,4! -11,-16 -6,-38 0,-44 6,-38 11,-16 8,4!", colors.main);
      pen.fill("-3.4,0! -5,-16 -2,-32 0,-35 2,-32 5,-16 3.4,0!", colors.accent);
    });
  }

  const head = mirrored("50,18 68,22 80,38 86,58 76,76 50,82");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 34,14! 24,40 20,60 36,86! 0,86!", colors.mainShade));
  drawEyes(pen, { x: 50, y: 42, scale: 1.15, gap: 9 });
  pen.inked(mirrored("50,56 62,54 74,62 70,74 50,76"), colors.cream);
  pen.inked("43,70! 50,71! 50,88! 43.6,87!", colors.cream);
  pen.inked("57,70! 50,71! 50,88! 56.4,87!", colors.cream);
  pen.inked(mirrored("50,53 56,53 58,56 54,60 50,61"), colors.tongue);
  if (!pen.small) {
    pen.bothSides(() => {
      pen.tube("70,64 84,61 96,62", 1.4, colors.ink, 0);
      pen.tube("70,68 84,69 94,74", 1.4, colors.ink, 0);
    });
  }
};

export const frog: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline(oval(72, 22, 16), colors.main);

    const eyeball = oval(72, 22, 11);
    pen.inked(eyeball, colors.cream);
    pen.fill(oval(70, 23, 5.4), colors.ink);
    pen.fill(oval(72, 20.6, 1.8), colors.cream);
    pen.inside(eyeball, () => pen.fill("54,8! 90,8! 90,12! 54,20!", colors.main));
    pen.brush("60,17 72,11 86,10", 4);
  });

  const head = mirrored("50,26 70,28 92,44 94,62 78,82 50,88");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,20! 30,20! 16,46 20,66 40,92! 0,92!", colors.mainShade);
    pen.fill(
      mirrored("50,66 80,62 100,58! 100,100! 50,100"),
      lightnessOf(colors.accent) > 0.7 ? colors.accent : colors.cream,
    );
  });
  pen.brush("10,54 50,68 90,54", 3.6);
  pen.fill(oval(45, 46, 1.6), colors.ink);
  pen.fill(oval(55, 46, 1.6), colors.ink);
  pen.outline("52,65! 62,64! 72,80 80,92 74,98 64,90 56,78!", colors.tongue);
};
