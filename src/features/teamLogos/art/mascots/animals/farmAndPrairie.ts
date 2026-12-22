import { drawEyes, drawGlare, glowingIris } from "../parts/eyes";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

/** In profile, with the mane blowing back. */
export const mustang: Drawing = (pen) => {
  const { colors } = pen;
  const mane =
    "58,10! 44,2 28,4 8,-4! 14,8 2,14! 14,20 -4,32! 12,34 -2,50! 12,50 2,68! 16,64 10,84! 26,76 24,98! 44,86 56,60 66,30";
  pen.outline(mane, colors.accent);
  if (!pen.small) {
    pen.brush("50,14 34,14 16,8", 2.6);
    pen.brush("44,26 26,26 8,28", 2.6);
    pen.brush("40,40 26,42 10,46", 2.6);
    pen.brush("38,56 26,60 14,70", 2.6);
  }
  pen.outline("52,18! 50,-2 58,-12! 66,-2 66,14!", colors.main);

  const head =
    "50,14! 62,8 74,14 82,28 94,46 104,58 106,68 101,75 92,75 86,72! 90,80 84,84 76,80 66,70! 58,72 54,84 56,104! 30,108! 24,90 28,66 38,44 44,26";
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("30,0! 48,0! 50,30 46,54 40,80 44,112! 10,112!", colors.mainShade);
    pen.fill("70,14 80,28 92,46 88,46 76,34 68,20", colors.cream);
  });
  pen.fill("96,62 101,62 101,67 96,67", colors.ink);
  pen.brush("86,72 92,71 99,74", 2.2);
  drawGlare(pen, { x: 78, y: 34, scale: 0.01 });
  pen.place({ x: 77, y: 32, stretch: -1, turn: 22 }, () => {
    drawGlare(pen, { x: 0, y: 0, scale: 1.02 });
    pen.brush("-1,-4 7,-9 18,-10", 4);
  });
  pen.brush("64,70 54,62 52,46", 2.8);
  pen.brush("58,14 57,2 59,-4", 3);
  pen.outline("62,8! 74,6 78,18! 82,26! 72,22 64,24 56,20!", colors.accent);
};

/** Front view, with steam from the nose. */
export const stallion: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("56,22! 62,4 74,-6! 80,10 74,28!", colors.main);
    pen.fill("64,18! 68,8 72,4! 74,14 71,22!", colors.ink);
  });
  pen.outline(
    "46,18! 32,8 12,8! 20,18 4,24! 18,30 4,42! 20,44 8,60! 24,58 18,76! 34,70 40,40!",
    colors.accent,
  );
  pen.outline(
    "54,18! 68,8 88,8! 80,18 96,24! 82,30 96,42! 80,44 92,60! 76,58 82,76! 66,70 60,40!",
    colors.accent,
  );

  const head = mirrored("50,14 64,17 74,30 74,44 67,60 68,74 71,86 64,98 50,102");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 38,0! 34,30 40,58 36,84 46,106! 0,106!", colors.mainShade);
    pen.fill(mirrored("50,28 56,34 55,62 50,72"), colors.cream);
  });
  pen.bothSides(() => {
    drawGlare(pen, { x: 57, y: 42, iris: glowingIris(colors) });
    pen.brush("55,37 63,31 75,30", 4.4);
    pen.fill("57,82! 64,78 68,84 63,90 58,88", colors.ink);
  });
  pen.brush("38,95 50,91 62,95", 2.6);
  pen.outline(
    "50,6! 60,10 64,20! 58,26 58,38! 50,32 46,46! 42,34 38,36! 38,22 38,10",
    colors.accent,
  );
  if (!pen.small) {
    pen.bothSides(() =>
      pen.merge([oval(80, 92, 6), oval(89, 90, 7), oval(98, 86, 5), oval(88, 97, 5)], colors.cream),
    );
  }
};

export const bull: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const horn = "70,26! 86,24 94,10 92,-6! 108,6 108,28 94,42 74,42!";
    pen.outline(horn, colors.cream);
    pen.inside(horn, () =>
      pen.fill("70,46! 90,38 102,22 100,0! 116,0! 112,50!", colors.creamShade),
    );
    pen.outline("74,42! 90,42 98,50! 88,58 72,54!", colors.main);
  });

  const head = mirrored("50,14 66,16 78,28 78,48 70,62 72,80 64,94 50,96");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 40,0! 30,28 36,60 32,84 48,100! 0,100!", colors.mainShade));
  pen.inked(mirrored("50,66 64,66 74,76 70,92 50,97"), colors.mainLight);
  pen.bothSides(() => {
    pen.fill("57,78 63,73 68,78 64,83", colors.ink);
    drawGlare(pen, { x: 55, y: 46, scale: 1.1, iris: glowingIris(colors) });
    pen.brush("52,40 62,34 78,32", 5);
  });
  pen.tube(
    "42,82 41,93 50,99 59,93 58,82",
    3,
    colors.brighter === colors.main ? "#ffcf4a" : colors.brighter,
  );
  pen.inked("50,42! 43,34! 40,38! 36,24 42,12 50,8 58,12 64,24 60,38! 57,34!", colors.accent);
};

export const bison: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const horn = "72,40! 84,40 92,33 94,22 89,9! 104,17 108,32 101,46 88,54 74,54!";
    pen.outline(horn, colors.cream);
    pen.inside(horn, () =>
      pen.fill("70,56! 88,48 98,38 100,24 95,12! 114,16! 112,60!", colors.creamShade),
    );
  });

  const wool = mirrored(
    "50,4 58,7 66,6! 68,13 78,14! 78,22 87,27! 84,37 87,47! 82,52 84,63! 77,66 76,78! 69,78 67,89! 61,88 50,104!",
  );
  pen.outline(wool, colors.main);
  pen.inside(wool, () => pen.fill("0,0! 36,0! 26,24 24,50 36,80 50,106! 0,106!", colors.mainShade));

  const face = mirrored("50,34 64,36 71,44 68,58 69,72 66,84 58,90 50,91");
  pen.inked(face, colors.mainShade);

  const muzzle = mirrored("50,66 62,65 71,71 71,82 62,91 50,93");
  pen.inked(muzzle, lightnessOf(colors.accent) > 0.5 ? colors.accent : colors.cream);
  pen.bothSides(() => pen.fill("55,75.6! 60,70.6 67,73 65.6,79.4 59,81", colors.ink));
  pen.brush("38,86.4 50,83.4 62,86.4", 2.6);
  pen.bothSides(() => {
    drawGlare(pen, { x: 54, y: 55, scale: 1.02 });
    pen.brush("51,49 60,45 74,40", 5);
  });

  const forelock =
    "50,47! 45,43! 43,49! 37,42! 32,46! 27,32 31,17 42,9 50,8 58,9 69,17 73,32 68,46! 63,42! 57,49! 55,43!";
  pen.inked(forelock, colors.main);
  if (!pen.small) {
    pen.brush("50,14 46,24 50,36", 2.4);
    pen.brush("38,18 34,27 37,36", 2.4);
    pen.brush("62,18 66,27 63,36", 2.4);
    pen.bothSides(() => {
      pen.brush("79,34 80,42 76,48", 2.4);
      pen.brush("77,56 77,62 73,68", 2.4);
    });
    pen.brush("46,94 47,97 50,101", 2);
  }
};

export const sheep: Drawing = (pen) => {
  const { colors } = pen;
  pen.merge(
    [
      oval(50, 16, 14),
      oval(32, 20, 13),
      oval(68, 20, 13),
      oval(20, 34, 12),
      oval(80, 34, 12),
      oval(20, 52, 11),
      oval(80, 52, 11),
      oval(50, 34, 24),
    ],
    colors.cream,
  );
  pen.bothSides(() => pen.outline("70,40! 86,38 96,48! 86,56 70,52!", colors.main));

  const head = mirrored("50,30 64,32 72,46 68,68 60,84 50,87");
  pen.outline(head, colors.main);
  drawEyes(pen, { x: 50, y: 50, scale: 1.05 });
  pen.fill("44,72! 56,72! 50,78!", colors.ink);
  pen.brush("40,80 50,80 60,77", 2.6);
};
