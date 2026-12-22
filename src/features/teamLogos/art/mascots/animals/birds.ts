import { drawCap } from "../parts/cap";
import { drawDoubleNote, drawNote } from "../parts/effects";
import { drawEyes, drawGlare } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const raven: Drawing = (pen) => {
  const { colors } = pen;
  const head =
    "60,14! 46,4 28,6! 24,2 14,4! 16,12 4,16! 12,24 0,34! 10,38 0,52! 12,54 4,70! 18,68 14,86! 28,80 28,98! 40,86 48,100! 54,84 62,86! 62,72 70,62 76,48 74,28";
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("-6,30! 16,30 22,54 40,70 60,66! 60,110! -6,110!", colors.mainShade);
    pen.fill("40,12 56,14 68,26 60,26 50,20 38,18", colors.mainLight);
  });
  pen.outline("66,46! 78,54 92,58! 84,68 72,68 62,58!", colors.ink);
  pen.outline("62,18! 82,14 104,30 114,46! 98,42 82,46 66,50!", colors.accent);
  pen.fill("66,50! 82,46 98,42 114,46! 98,36 82,38 65,42!", colors.accentShade);
  pen.line("76,26 84,28", 2.4);
  pen.inked("67,48! 80,54 92,56! 84,63 72,63 63,56!", colors.accentShade);
  // Shows only as part of the outline.
  drawBall(pen, { x: 86, y: 52, radius: 0.01 });
  pen.place({ x: 60, y: 36, stretch: -1, turn: 6 }, () => {
    drawGlare(pen, { x: 0, y: 0, scale: 1.12, iris: colors.brighter });
    pen.brush("-5,-5 8,-10 24,-8", 4.6, colors.ink);
  });
  if (!pen.small) {
    pen.brush("30,30 20,32 12,30", 2.4, colors.ink);
    pen.brush("28,46 18,52 10,54", 2.4);
    pen.brush("36,60 28,70 20,74", 2.4);
    pen.brush("48,66 44,76 42,84", 2.4);
  }
};

export const lark: Drawing = (pen, look) => {
  const { colors } = pen;
  if (!pen.small) {
    pen.tube("44,92 42,104", 3.4, colors.dough);
    pen.tube("56,92 58,104", 3.4, colors.dough);
    pen.outline("18,70! 0,78 -10,92! 4,92 14,90 28,84!", colors.mainShade);
    drawDoubleNote(pen, { x: 96, y: 12, scale: 1.15, turn: 8 });
    drawNote(pen, { x: 102, y: 46, scale: 0.9, turn: -10 });
  }

  const body = "46,10 64,14 74,28 78,46 78,66 68,86 48,94 28,86 18,68 20,46 24,24 32,14";
  pen.outline(body, colors.main);
  pen.inside(body, () => {
    pen.fill("52,46! 90,40! 90,100! 34,100! 34,74 42,56", colors.cream);
    if (!pen.small) {
      for (const [x, y] of [
        [56, 64],
        [66, 66],
        [60, 74],
        [70, 76],
        [52, 82],
        [62, 84],
      ]) {
        pen.brush(`${x - 3},${y - 2} ${x},${y + 1.6} ${x + 3},${y - 2}`, 2, colors.accent);
      }
    }
  });
  if (!pen.small) {
    const wing = "26,52! 40,50 48,62 44,78 28,88 10,84! 18,76 10,70!";
    pen.inked(wing, colors.mainShade);
    pen.brush("24,66 34,68 38,74", 2.2);
    pen.brush("22,76 30,77 35,80", 2);
  }
  pen.outline("70,30! 82,22 98,20! 90,32 72,40!", colors.gold);
  pen.outline("71,42! 82,44 92,54! 80,56 69,50!", colors.gold);
  pen.fill("71,37! 80,38! 78,47! 70,46!", colors.tongue);
  drawEyes(pen, { x: 53, y: 34, scale: 0.98, mood: "happy", gap: 9 });
  drawCap(pen, {
    x: 46,
    y: 19,
    scale: 0.88,
    turn: -12,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};

export const seagull: Drawing = (pen, look) => {
  const { colors } = pen;
  const chest = mirrored("50,60 66,62 76,80 80,102! 50,106");
  if (!pen.small) {
    pen.outline(chest, colors.cream);
    pen.inside(chest, () => pen.fill("0,60! 34,60! 30,80 32,110! 0,110!", colors.creamShade));
    pen.bothSides(() => pen.outline("72,74! 84,78 90,94 88,104! 78,102! 72,90", colors.main));
  }

  const head = mirrored("50,10 66,13 77,26 79,44 73,60 62,70 50,72");
  pen.outline(head, colors.cream);
  pen.inside(head, () => pen.fill("0,0! 38,0! 28,26 30,52 44,76! 0,76!", colors.creamShade));
  drawEyes(pen, {
    x: 50,
    y: 34,
    scale: 1.2,
    mood: "odd",
    gap: 9,
    skin: colors.creamShade,
    look: [0, 0],
  });

  const beak = mirrored("50,42 60,44 78,52 74,60! 62,56 50,57");
  pen.outline("30,58! 40,54 60,54 70,58! 62,74 50,78 38,74", "#e8950f");
  if (!pen.small) {
    drawBall(pen, { x: 50, y: 62, radius: 9.6 });
  }
  pen.outline(beak, colors.gold);
  pen.fill("60,55! 70,54 77,54! 74,60!", colors.tongue);
  pen.line("44,48 47,49", 1.8);
  pen.line("56,48 53,49", 1.8);
  drawCap(pen, {
    x: 49,
    y: 18,
    scale: 0.86,
    turn: -8,
    crown: colors.main,
    brim: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    letter: look.letter,
  });
};

export const heron: Drawing = (pen) => {
  const { colors } = pen;
  const wing = "16,60! 34,48 58,54 70,70 66,88 48,96 26,92 4,102! 12,88 -2,86! 10,76!";
  if (!pen.small) {
    pen.tube("44,94 44,118 52,120", 3, colors.dough);
    pen.tube("56,92 58,104 48,108 47,112", 3, colors.dough);
  }
  pen.outline(
    "52,60! 74,52 76,40 62,34 52,24 56,8 72,2 84,8 88,20 80,30 86,38 88,54 80,72 66,84!",
    colors.main,
  );
  pen.fill("68,58! 78,50 80,40! 84,46 82,60 72,74!", colors.cream);
  pen.outline(wing, colors.main);
  pen.inside(wing, () => pen.fill("-6,80! 24,74 46,82 72,74! 72,110! -6,110!", colors.accent));
  if (!pen.small) {
    pen.brush("26,64 38,66 50,74", 2.4);
    pen.brush("18,76 30,78 40,84", 2.4);
  }
  pen.outline("66,2! 48,-4 28,4! 46,8 60,14!", colors.accent);
  pen.outline("84,8! 104,14 128,26! 104,26 84,24!", colors.gold);
  pen.line("86,18 106,21", 1.8);
  pen.inked(oval(77, 12, 6), colors.cream);
  pen.fill(oval(78.6, 12.6, 3), colors.ink);
  pen.brush("68,8 77,4 87,8", 4);
};

export const duck: Drawing = (pen, look) => {
  const { colors } = pen;
  const head = mirrored("50,10 68,14 80,30 82,50 72,68 50,74");
  pen.outline(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 36,0! 26,30 30,60 46,80! 0,80!", colors.mainShade));
  drawEyes(pen, { x: 50, y: 38, scale: 1.2, mood: "sly", gap: 9 });
  pen.outline(mirrored("50,48 62,50 84,62 86,72 66,76 50,78"), colors.gold);
  pen.line("22,68 40,70 50,67 60,70 78,68", 2.4);
  pen.fill(oval(45, 57, 1.6), colors.ink);
  pen.fill(oval(55, 57, 1.6), colors.ink);
  drawCap(pen, {
    x: 49,
    y: 20,
    scale: 0.9,
    turn: -8,
    crown: colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};

export const penguin: Drawing = (pen, look) => {
  const { colors } = pen;
  const head = mirrored("50,6 70,10 84,30 86,56 82,82 66,96 50,98");
  pen.outline(head, colors.main);
  if (!pen.small) {
    pen.bothSides(() => pen.outline("82,46! 98,60 102,82! 90,80 82,70!", colors.mainShade));
  }
  pen.inside(head, () =>
    pen.fill(mirrored("50,34 58,24 72,28 76,46 74,78 62,94 50,96"), colors.cream),
  );
  drawEyes(pen, { x: 50, y: 42, scale: 1.05, gap: 9, skin: colors.cream });
  pen.outline(mirrored("50,48 60,52 64,57 56,62 50,66"), colors.gold);
  pen.line("37,57 50,59 63,57", 2);
  drawCap(pen, {
    x: 49,
    y: 18,
    scale: 0.95,
    turn: -7,
    crown: colors.accent,
    brim: colors.cream === colors.accent ? colors.main : colors.cream,
    letter: look.letter,
  });
};
