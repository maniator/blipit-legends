import { drawGlare, glowingIris } from "../parts/eyes";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

/** Coiled, with the mouth wide open. */
export const viper: Drawing = (pen) => {
  const { colors } = pen;
  if (!pen.small) {
    pen.outline("20,86 34,76 66,76 82,86 86,98 70,108 32,108 14,98", colors.mainShade);

    const coil = "28,80! 24,64 34,52! 66,52! 76,64 72,82 50,90";
    pen.outline(coil, colors.main);
    pen.inside(coil, () => pen.fill(mirrored("50,50 62,50! 64,90! 50,92"), colors.accent));
    pen.line("30,96 50,101 72,96", 2.4);
  }

  const head = mirrored("50,4 62,6 74,16 90,28! 94,42 82,54 74,72 62,82 50,84");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 40,0! 26,24 20,44 34,76! 46,90! 0,90!", colors.mainShade));

  const mouth = mirrored("50,46 68,46 80,40! 76,62 64,77 50,79");
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(50, 80, 16, 13), colors.tongue);
    pen.bothSides(() => {
      pen.fill("59,42! 68,42! 64,65!", colors.cream);
      pen.fill("60,84! 63,70! 67,82!", colors.cream);
    });
  });
  pen.tube("50,72 50,88 44,98", 2.4, colors.tongue);
  pen.tube("50,88 56,98", 2.4, colors.tongue);
  pen.line("50,70 50,88", 2.4, colors.tongue);
  pen.bothSides(() => {
    drawGlare(pen, { x: 57, y: 30, scale: 1.2, turn: 4, iris: glowingIris(colors) });
    pen.brush("53,26 66,18 86,20", 5);
    pen.fill("54,38 57,37 57,41 54,41", colors.ink);
  });
  if (!pen.small) {
    pen.fill("50,8! 55,16 50,24! 45,16", colors.accent);
    pen.bothSides(() => pen.fill("60,10! 67,15 63,20!", colors.accent));
  }
};

export const cobra: Drawing = (pen) => {
  const { colors } = pen;
  const hood = mirrored("50,2 66,4 84,18 96,42 92,66 76,84 66,104! 50,108");
  pen.outline(hood, colors.main);
  pen.inside(hood, () => {
    pen.fill("0,0! 36,0! 16,22 12,44 24,74 36,110! 0,110!", colors.mainShade);
    pen.fill(mirrored("50,40 66,44 72,60 64,80 62,110! 50,110"), colors.accent);
    if (!pen.small) {
      for (const y of [84, 93, 102]) {
        pen.line(`36,${y} 50,${y + 2.4} 64,${y}`, 2.2, colors.ink);
      }
    }
    pen.bothSides(() => pen.fill("80,30! 88,42 86,58 78,66! 82,48", colors.accent));
  });

  const head = mirrored("50,12 62,14 72,26 76,40 68,52 60,64 50,66");
  pen.inked(head, colors.main);
  pen.bothSides(() => {
    drawGlare(pen, { x: 55, y: 36, scale: 1.02, iris: glowingIris(colors) });
    pen.brush("52,31 62,24 75,24", 4.6);
    pen.fill(oval(54.6, 45, 1.4), colors.ink);
  });

  const mouth = mirrored("50,50 60,50 68,46! 64,62 50,68");
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => pen.bothSides(() => pen.fill("55,48! 62,48! 58.6,62!", colors.cream)));
  pen.line("50,62 50,76", 2.6, colors.tongue);
  pen.line("50,76 45,83", 2.4, colors.tongue);
  pen.line("50,76 55,83", 2.4, colors.tongue);
};

export const alligator: Drawing = (pen) => {
  const { colors } = pen;
  const jaw = "20,60! 50,72 84,70 118,66! 120,78 104,88 70,92 38,92 14,82!";
  pen.outline(jaw, colors.main);
  pen.inside(jaw, () =>
    pen.fill(
      "0,76! 60,82 124,74! 124,100! 0,100!",
      colors.accent === colors.cream ? colors.cream : colors.accentLight,
    ),
  );

  const mouth = "36,60! 118,44! 116,72! 60,78!";
  pen.outline(mouth, colors.ink);
  for (const x of [58, 71, 84, 97, 110]) {
    pen.fill(
      `${x - 6},${82 - x * 0.09}! ${x + 4},${82 - x * 0.09}! ${x - 1},${66 - x * 0.03}!`,
      colors.cream,
    );
  }

  const head =
    "2,46 12,30 26,24 32,10 46,6 58,14 62,28 84,36 100,32 114,34 122,44 118,54! 90,58 62,64 44,72 30,88 12,90 0,72";
  pen.outline(head, colors.main);
  pen.inside(head, () =>
    pen.fill(
      "-4,40! 14,40! 20,62 44,66 80,52 122,46! 122,62! 60,70! 40,96! -4,100!",
      colors.mainShade,
    ),
  );
  for (const x of [62, 75, 88, 101, 113]) {
    pen.fill(
      `${x - 5.6},${66 - (x - 60) * 0.17}! ${x + 5.6},${64 - (x - 60) * 0.17}! ${x + 0.6},${77 - (x - 60) * 0.12}!`,
      colors.cream,
    );
  }
  pen.inked(oval(48, 24, 9), colors.cream);
  pen.fill(oval(52, 25, 4), colors.ink);
  pen.brush("32,17 46,13 62,24", 5.4);
  pen.fill(oval(111, 40, 2.6), colors.ink);
  if (!pen.small) {
    for (const [x, y] of [
      [4, 44],
      [13, 30],
      [23, 22],
    ]) {
      pen.fill(oval(x + 8, y + 12, 2.4), colors.mainLight);
    }
    pen.brush("22,66 30,72 32,80", 2.4);
  }
};

export const dragon: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("60,20! 72,8 78,-10! 88,8 82,28!", colors.accent);
    pen.outline("76,40! 92,34 104,20! 104,38 98,56 80,58!", colors.mainShade);
  });

  const head = mirrored("50,10 60,14! 72,22 82,38 80,52 72,60 74,76 66,92 50,96");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 40,0! 24,30 30,60 30,80 46,100! 0,100!", colors.mainShade));
  for (const y of [14, 24, 34]) {
    pen.inked(`50,${y - 6}! 55,${y + 6}! 45,${y + 6}!`, colors.accent);
  }
  pen.bothSides(() => {
    drawGlare(pen, { x: 55, y: 46, scale: 1.15, iris: glowingIris(colors) });
    pen.brush("52,41 64,33 82,28", 5);
    pen.fill("57,66 62,62 65,67 60,70", colors.ink);
  });

  const mouth = mirrored("50,76 62,77 72,70! 68,88 50,92");
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(50, 94, 9, 6), colors.tongue);
    pen.bothSides(() => {
      pen.fill("60,74! 68,72! 65,85!", colors.cream);
      pen.fill("50,74! 57,75! 53.6,82!", colors.cream);
    });
  });
};
