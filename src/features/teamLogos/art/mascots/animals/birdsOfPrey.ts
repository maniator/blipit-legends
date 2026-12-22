import { drawGlare, glowingIris } from "../parts/eyes";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

/** In profile, with a white head. */
export const eagle: Drawing = (pen) => {
  const { colors } = pen;
  const shoulders =
    "10,60! 6,74 -4,86! 10,84 8,100! 22,92 28,106! 38,94 50,104! 54,90 64,92! 66,74 60,60!";
  pen.outline(shoulders, colors.main);
  pen.inside(shoulders, () =>
    pen.fill("-6,58! 18,58! 22,80 40,90 40,110! -6,110!", colors.mainShade),
  );

  const head =
    "62,16! 48,8 30,10! 16,14 8,12! 12,20 0,26! 8,32 -4,42! 6,46 -2,60! 10,60 8,74! 22,68 26,82! 36,72 46,80! 52,68 66,66! 74,50 74,30";
  pen.outline(head, colors.cream);
  pen.inside(head, () =>
    pen.fill("-6,30! 14,34 20,50 40,62 70,56! 66,90! -6,90!", colors.creamShade),
  );

  const beak = "62,18! 78,14 94,22 102,38 101,56! 96,48 88,47 80,48! 74,54 66,56! 60,40";
  pen.outline(beak, lightnessOf(colors.accent) > 0.55 ? colors.accent : colors.gold);
  pen.fill(
    "80,48! 88,47 95,48 101,56! 98,46 90,42 78,43 66,50! 66,56! 74,54",
    lightnessOf(colors.accent) > 0.55 ? colors.accentShade : colors.goldShade,
  );
  pen.line("62,48 74,46 84,40", 2.2);
  pen.line("80,25 85,27", 2.4);
  pen.place({ x: 62, y: 34, stretch: -1, turn: 8 }, () => {
    drawGlare(pen, { x: 0, y: 0, scale: 1.15 });
    pen.brush("-6,-4 8,-10 26,-9", 5.4);
  });
  if (!pen.small) {
    pen.brush("30,24 20,28 12,28", 2.6);
    pen.brush("28,40 18,46 10,48", 2.6);
    pen.brush("36,54 28,62 20,64", 2.6);
  }
};

/** Diving, with the wings swept back. */
export const hawk: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const wing =
      "56,44! 70,26 92,16 116,18! 106,26 114,34! 101,38 107,49! 93,50 96,62! 82,60 82,72! 66,68!";
    pen.outline(wing, colors.main);
    pen.inside(wing, () => pen.fill("60,60! 78,42 96,30 122,28! 122,80! 60,80!", colors.accent));
    if (!pen.small) {
      pen.brush("104,27 90,31 78,40", 2.4);
      pen.brush("98,40 88,43 78,52", 2.4);
    }
  });
  pen.outline(mirrored("50,60 60,74 62,96! 56,92! 50,102!"), colors.accent);

  const head = mirrored("50,18 62,20 74,32 77,48 70,64! 66,62 62,76! 57,72 50,86!");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 42,10! 34,34 38,60 50,90! 0,90!", colors.mainShade));
  pen.bothSides(() => {
    pen.fill("54,56! 66,56 74,50! 70,64! 66,62 62,74!", colors.cream);
    drawGlare(pen, { x: 56, y: 46, scale: 1.02, iris: glowingIris(colors) });
    pen.brush("51,43 62,34 78,30", 5.6);
  });

  const beak = mirrored("50,44 57,47 60,55 55,62 50,73!");
  pen.inked(beak, lightnessOf(colors.accent) > 0.6 ? colors.accent : colors.gold);
  pen.line("44,58 50,55 56,58", 1.8);
  pen.fill(oval(46.6, 51, 1.1), colors.ink);
  pen.fill(oval(53.4, 51, 1.1), colors.ink);
};

export const falcon: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() =>
    pen.outline("66,70! 82,66 96,76! 88,80 94,92! 82,90 80,102! 66,96 50,104!", colors.accent),
  );

  const head = mirrored("50,8 68,12 82,26 88,46 86,64 78,76! 74,72 70,88! 62,82 50,98!");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.bothSides(() => {
      pen.fill("50,100! 56,62 70,60 90,40! 100,80! 70,100!", colors.cream);
      pen.fill("60,54! 80,48! 76,62 72,76! 66,66!", colors.main);
    });
    pen.fill("0,0! 38,0! 24,24 20,46! 8,60!", colors.mainShade);
    pen.fill("8,56! 24,58! 34,72! 38,66! 42,64! 50,100! 0,100!", colors.creamShade);
    pen.fill("24,50! 40,54! 34,66! 28,76! 24,62!", colors.mainShade);
  });
  pen.bothSides(() => {
    pen.inked(
      oval(66, 46, 9.6),
      lightnessOf(colors.accent) > 0.6 ? colors.accent : colors.gold,
      1.2,
    );
    pen.fill(oval(65, 46.6, 5.4), colors.ink);
    pen.fill(oval(67, 44, 1.8), colors.cream);
    pen.inked("52,46! 56,38 72,32 90,30! 84,38 74,41 64,42!", colors.main);
  });

  const beak = mirrored("50,46 58,48 62,56 57,66 50,80!");
  pen.inked(beak, colors.gold);
  pen.fill("50,46 42,48 38,56 43,66 50,80! 48,64", colors.goldShade);
  pen.fill(oval(45, 54, 1.5), colors.ink);
  pen.fill(oval(55, 54, 1.5), colors.ink);
  if (!pen.small) {
    pen.brush("50,14 50,22 50,34", 3, colors.mainShade);
  }
};

export const condor: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const wing =
      "54,68! 72,48 96,44 116,52! 108,58 114,70! 102,70 105,84! 92,80 92,94! 78,86 66,92!";
    pen.outline(wing, colors.main);
    if (!pen.small) {
      pen.brush("106,60 94,60 82,66", 2.4);
      pen.brush("98,74 90,72 80,76", 2.4);
    }
  });
  pen.merge(
    [oval(28, 72, 10), oval(39, 78, 10), oval(50, 80, 10), oval(61, 78, 10), oval(72, 72, 10)],
    colors.cream,
  );

  const head = mirrored("50,10 62,12 70,24 71,40 64,56 62,72 50,76");
  pen.outline(head, colors.accent === colors.cream ? colors.mainLight : colors.accent);
  pen.inside(head, () =>
    pen.fill(
      "0,0! 42,0! 38,30 42,54 44,80! 0,80!",
      colors.accent === colors.cream ? colors.main : colors.accentShade,
    ),
  );
  pen.outline("44,16! 40,0 48,-6 52,2 58,-4 60,6 56,18!", colors.tongue);
  pen.bothSides(() => {
    drawGlare(pen, { x: 55, y: 32, scale: 0.98 });
    pen.brush("52,28 60,22 73,20", 5);
  });
  pen.inked(mirrored("50,32 58,35 61,45 57,56 50,70!"), colors.dough);
  pen.line("42,48 50,45 58,48", 2);
  pen.fill(oval(46.6, 40, 1.2), colors.ink);
  pen.fill(oval(53.4, 40, 1.2), colors.ink);
  if (!pen.small) {
    pen.bothSides(() => pen.line("65,48 62,52 63,56", 1.6));
  }
};

export const owl: Drawing = (pen) => {
  const { colors } = pen;
  if (!pen.small) {
    pen.bothSides(() => {
      pen.outline("76,50! 92,58 98,76 88,97! 82,88 77,93! 70,80", colors.mainShade);
      pen.brush("88,66 90,76 86,86", 2.2);
    });
  }

  const body = mirrored("50,18 66,18 80,24 88,42 85,64 76,86 62,97 50,99");
  pen.outline(body, colors.main);
  pen.inside(body, () => {
    pen.fill("0,0! 20,0! 17,20 15,45 22,75 44,101! 0,101!", colors.mainShade);
    if (!pen.small) {
      pen.fill(
        mirrored("50,66 66,70 70,84 62,102! 50,103"),
        colors.accentLight === colors.accent ? colors.accent : colors.cream,
      );
      for (const [x, y] of [
        [42, 79],
        [50, 79],
        [58, 79],
        [46, 87],
        [54, 87],
        [50, 95],
      ]) {
        pen.line(`${x - 4},${y - 2} ${x},${y + 2} ${x + 4},${y - 2}`, 1.8, colors.mainShade);
      }
    }
  });

  const faceDisc = "50,36! 60,28 76,30 83,45 78,61 64,67 50,60! 36,67 22,61 17,45 24,30 40,28";
  pen.inked(faceDisc, colors.cream);
  pen.bothSides(() => {
    const eye = oval(66, 47, 11.4);
    pen.inked(eye, colors.accent, 1.2);
    pen.fill(oval(64.6, 48, 6), colors.ink);
    pen.fill(oval(67, 45.4, 2), colors.cream);
  });
  pen.outline(
    "50,30! 60,29 74,21 90,-3! 93,20 84,38 66,41 50,50! 34,41 16,38 7,20 10,-3! 26,21 40,29",
    colors.main,
  );
  pen.fill(
    "50,39! 62,35 78,28 89,8! 89,24 80,35 66,38 50,46! 34,38 20,35 11,24 11,8! 22,28 38,35",
    colors.mainShade,
  );
  pen.inked(
    "50,48! 56,54 55,63 50,71! 45,63 44,54",
    lightnessOf(colors.accent) > 0.6 ? colors.accent : colors.dough,
  );
  pen.brush("50,50 49,56 50,64", 1.6);
};
