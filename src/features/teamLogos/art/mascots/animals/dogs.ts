import { drawCap } from "../parts/cap";
import { drawEyes, drawGlare, glowingIris } from "../parts/eyes";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";
import { drawSnout } from "./snout";

export const fox: Drawing = (pen) => {
  const { colors } = pen;
  const iris = lightnessOf(colors.accent) > 0.6 ? colors.accent : colors.cream;
  pen.bothSides(() => {
    pen.outline("57,31! 64,14 80,2! 87,20 85,42!", colors.main);
    pen.fill("67,28! 70,18 78,11! 81,24 79,36!", colors.ink);
  });

  const head = mirrored("50,27 64,28 80,36 95,58! 86,59 85,70! 76,69 66,78 58,90 50,94");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,20! 36,20! 27,38 24,55 38,80 50,96! 0,100!", colors.mainShade);
    pen.bothSides(() =>
      pen.fill("50,97! 50,82! 58,76 62,64 74,57 97,55! 90,75! 70,82!", colors.cream),
    );
    pen.fill("0,50! 5,55! 26,57 38,64 42,76 50,82! 50,98! 0,98!", colors.creamShade);
  });
  pen.bothSides(() => {
    drawGlare(pen, {
      x: 57,
      y: 57,
      scale: 1.12,
      iris,
    });
    pen.brush("53,50 64,44 79,40", 4.2);
  });
  pen.fill(mirrored("50,77 57,78 59,81.6 54,87 50,88.4"), colors.ink);
  if (!pen.small) {
    pen.fill(oval(47.6, 80, 2, 1), colors.mainLight);
  }
  pen.brush("50,86 48,88.4 40,86 31,78", 2.4);
  pen.brush("50,86 53,89 62,85 71,74", 2.8);
  pen.fill("61,85.2! 66.4,80! 66,87!", colors.ink);
  pen.fill("62.4,84.4! 65.6,81.4! 65.2,85.4!", colors.cream);
  if (!pen.small) {
    pen.bothSides(() => pen.brush("50,34 52,42 50,50", 3, colors.mainShade));
  }
};

export const wolf: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("58,28! 68,6 80,-6! 88,14 88,38!", colors.main);
    pen.fill("68,24! 74,10 79,5! 82,18 81,32!", colors.ink);
  });

  const head = mirrored(
    "50,22 60,18! 66,26 80,32 88,44 100,58! 90,60 97,74! 84,72 82,88! 70,82 64,98 50,102",
  );
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 38,0! 28,28 22,50 28,74 44,106! 0,106!", colors.mainShade);
    pen.bothSides(() =>
      pen.fill("56,60! 66,62 78,56 102,58! 100,110! 50,110! 50,80!", colors.cream),
    );
    pen.fill("0,58! 22,56 34,62 44,60! 42,80 50,110! 0,110!", colors.creamShade);
  });
  pen.fill("50,26! 56,38 54,56 50,62! 46,56 44,38", colors.mainShade);
  pen.bothSides(() => {
    drawGlare(pen, { x: 55, y: 50, scale: 1.15, turn: -4, iris: glowingIris(colors) });
    pen.brush("52,45 64,37 82,33", 5);
    if (!pen.small) {
      pen.brush("88,64 82,66 77,70", 2.2);
      pen.brush("80,76 76,76 72,80", 2.2);
    }
  });
  drawSnout(pen, { y: 70, stretch: 0.94 });
};

export const husky: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("60,26! 68,8 78,-2! 88,14 88,36!", colors.main);
    pen.fill("69,24! 74,12 78,8! 82,18 81,30!", colors.cream);
  });

  const head = mirrored("50,18 66,20 82,30 90,48 88,64 76,76 66,90 50,95");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 36,0! 22,28 18,50 26,74 46,100! 0,100!", colors.mainShade);
    pen.bothSides(() =>
      pen.fill("50,46! 54,36 62,28 74,32 78,44 92,52! 100,100! 50,100!", colors.cream),
    );
    pen.fill("0,50! 22,44! 27,58 32,76 48,100! 0,100!", colors.creamShade);
  });
  drawEyes(pen, {
    x: 50,
    y: 46,
    scale: 1.05,
    mood: "wide",
    gap: 11.6,
    look: [0, 1],
    iris: lightnessOf(colors.accent) > 0.45 ? colors.accent : colors.accentLight,
  });
  pen.inked(mirrored("50,56 59,56 62,60 55,67 50,68"), colors.ink);
  pen.line("50,67 50,72", 2.2);

  const mouth = mirrored("50,73 58,75 70,68! 66,84 50,89");
  pen.inked(mouth, colors.ink);

  const tongue = "44,80! 50,78 57,79! 60,94 53,102 45,98";
  pen.outline(tongue, colors.tongue);
  pen.line("51,82 52,92", 1.6);
  if (!pen.small) {
    pen.bothSides(() => {
      for (const [x, y] of [
        [62, 66],
        [66, 63],
        [67, 68],
      ]) {
        pen.fill(oval(x, y, 1), colors.ink);
      }
    });
  }
};

export const hound: Drawing = (pen, look) => {
  const { colors } = pen;
  const head = mirrored("50,12 66,14 77,26 78,44 80,60 74,76 62,84 50,86");
  pen.outline(head, colors.cream);
  pen.inside(head, () => {
    pen.fill("0,0! 34,0! 28,30 30,60 44,90! 0,90!", colors.creamShade);
    pen.bothSides(() => pen.fill("54,8! 90,8! 90,56! 74,54 58,46 54,30", colors.main));
    pen.fill("10,8! 30,8! 27,30 28,50! 10,56!", colors.mainShade);
  });
  pen.bothSides(() => {
    const ear = "66,14! 82,12 95,28 101,54 97,76 86,82 77,70 76,48 72,32!";
    pen.outline(ear, colors.mainShade);
    pen.brush("86,30 91,50 88,68", 2.4);
  });
  drawEyes(pen, {
    x: 50,
    y: 42,
    scale: 1.05,
    mood: "sly",
    gap: 10,
    skin: colors.main,
  });

  const muzzle = mirrored("50,54 64,54 76,64 76,78 64,84 50,78");
  pen.inked(muzzle, colors.cream);

  const tongue = "44,78! 56,78! 57,92 50,98 44,92";
  pen.outline(tongue, colors.tongue);
  pen.line("50,82 50,90", 1.6);
  pen.inked(muzzle, colors.cream, 0);
  pen.brush("27,72 38,83 50,77", 2.6);
  pen.brush("73,72 62,83 50,77", 2.6);
  pen.inked(mirrored("50,49 60,49 64,54 57,62 50,63"), colors.ink);
  pen.line("50,62 50,77", 2.2);
  if (!pen.small) {
    pen.bothSides(() => {
      for (const [x, y] of [
        [62, 68],
        [67, 66],
        [66, 72],
      ]) {
        pen.fill(oval(x, y, 1.1), colors.ink);
      }
    });
  }
  drawCap(pen, {
    x: 49,
    y: 20,
    scale: 0.86,
    turn: -8,
    crown: colors.accent === colors.cream ? colors.main : colors.accent,
    brim: colors.main,
    letter: look.letter,
  });
};
