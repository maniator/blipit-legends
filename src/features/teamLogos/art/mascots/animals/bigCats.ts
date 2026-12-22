import { drawGlare, glowingIris } from "../parts/eyes";
import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";
import { drawSnout } from "./snout";

export const tiger: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("64,24! 72,8 86,6 95,18 90,36!", colors.main);
    pen.fill("73,20 81,13 88,20 85,30", colors.ink);
  });

  const head = mirrored("50,13 66,15 80,24 88,40 96,54! 88,60 91,70! 80,74 70,88 58,95 50,96");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 36,0! 22,24 18,50 26,74 46,100! 0,100!", colors.mainShade);
    pen.bothSides(() => pen.fill("62,60! 78,54 98,52! 98,100! 50,100! 56,70!", colors.cream));
    pen.fill("0,52! 20,54 36,60! 30,80 44,100! 0,100!", colors.creamShade);
    pen.bothSides(() => {
      pen.fill("50,12! 54,12! 53,26 50,36!", colors.ink);
      pen.fill("60,12! 67,14! 61,24 56,31!", colors.ink);
      pen.fill("90,36! 92,43! 82,43 74,40!", colors.ink);
      pen.fill("97,54! 94,61! 84,58 77,54!", colors.ink);
      pen.fill("90,68! 86,74! 80,68 75,62!", colors.ink);
      pen.fill("76,20! 83,26! 76,31 69,32!", colors.ink);
    });
  });
  pen.bothSides(() => {
    drawGlare(pen, { x: 56, y: 46, scale: 1.1, iris: glowingIris(colors) });
    pen.brush("53,41 62,36 76,33", 4);
  });
  drawSnout(pen, {
    y: 62,
    nose:
      colors.accent === colors.cream || lightnessOf(colors.accent) > 0.9
        ? colors.tongue
        : colors.accent,
    stretch: 1.14,
  });
};

export const lion: Drawing = (pen) => {
  const { colors } = pen;
  const mane = mirrored(
    "50,1 58,7 68,1! 73,11 85,9! 85,21 97,25! 92,35 102,45! 93,51 100,64! 89,67 91,81! 79,80 76,94! 64,91 50,104!",
  );
  pen.outline(mane, colors.accent);
  pen.inside(mane, () =>
    pen.fill("0,-4! 38,-4! 20,24 16,52 28,84 48,110! -6,110!", colors.accentShade),
  );
  if (!pen.small) {
    pen.bothSides(() => {
      for (const strand of [
        "66,10 72,16 74,22",
        "84,24 86,30 85,36",
        "91,48 88,54 84,58",
        "83,72 79,74 74,82",
      ]) {
        pen.brush(strand, 2.4);
      }
    });
  }
  pen.bothSides(() => {
    pen.inked(oval(76, 28, 8.4), colors.main);
    pen.fill(oval(76, 28.6, 4), colors.ink);
  });

  const head = mirrored("50,19 64,20 76,30 80,48 77,62 68,72 62,88 50,92");
  pen.inked(head, colors.main);
  pen.inside(head, () => pen.fill("0,0! 40,14! 28,30 26,54 36,76 44,96! 0,96!", colors.mainShade));
  pen.fill(mirrored("50,30 55,34 56,46 58,54! 50,54"), colors.mainLight);
  pen.bothSides(() => {
    drawGlare(pen, { x: 56, y: 45, scale: 0.98 });
    pen.brush("53,40 62,34 75,34", 4.6);
  });
  drawSnout(pen, { y: 60, stretch: 1.04 });
};

export const jaguar: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    pen.outline("66,24! 74,10 88,10 95,22 89,38!", colors.main);
    pen.fill("75,22 82,16 88,22 85,31", colors.ink);
  });

  const head = mirrored("50,12 68,14 82,25 90,44 91,62 82,76 70,90 50,97");
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 36,0! 20,24 16,50 26,74 46,100! 0,100!", colors.mainShade);
    pen.bothSides(() => {
      for (const [x, y, size, turn] of [
        [56, 18, 4.4, 0],
        [66, 22, 5, 40],
        [76, 30, 5, 60],
        [58, 29, 4, 10],
        [83, 45, 5, 80],
        [84, 59, 5, 110],
        [77, 70, 4.6, 140],
      ]) {
        pen.place({ x, y, turn }, () => {
          pen.fill(
            `${-size},0 ${-size * 0.4},${-size} ${size * 0.8},${-size * 0.7} ${size * 0.5},${-size * 0.1} ${-size * 0.2},${-size * 0.2} ${-size * 0.5},${size * 0.7}`,
            colors.ink,
          );
          if (!pen.small) pen.fill(oval(size * 0.4, size * 0.6, size * 0.34), colors.ink);
        });
      }
    });
  });
  pen.bothSides(() => {
    drawGlare(pen, { x: 56, y: 47, scale: 1.12, iris: glowingIris(colors) });
    pen.brush("53,42 62,37 78,33", 4.4);
  });
  drawSnout(pen, {
    y: 62,
    nose: colors.accent === colors.cream ? colors.tongue : colors.accent,
    stretch: 1.2,
  });
};

/** Three-quarter view, snarling to the right. */
export const panther: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline("20,30! 18,6 28,-4! 42,8 50,22!", colors.main);
  pen.fill("26,20! 25,8 29,4! 38,14 41,22!", colors.accent);
  pen.outline("56,18! 66,2 78,-2! 80,12 76,28!", colors.main);

  const head =
    "20,28 32,18 50,14 68,16 82,28 92,40 102,46! 104,54 99,60! 92,62 86,64! 80,66 70,68! 78,80 92,80! 88,92 74,99 58,94 46,102! 44,92 30,98! 30,86 14,86! 20,72 10,64! 16,52 14,40";
  pen.outline(head, colors.main);
  pen.inside(head, () => {
    pen.fill("0,0! 34,0! 26,30 26,56 40,78 56,86 62,104! 0,104!", colors.mainShade);
    pen.fill("50,20 66,20 80,32 76,34 64,28 50,26", colors.mainLight);
  });

  const mouth = "66,66! 78,68 98,61! 96,68 90,74 92,81! 84,88 70,86 60,76";
  pen.fill(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill("66,90 72,78 90,82! 86,92!", colors.tongue);
    pen.fill("90,60! 97,60! 93,74!", colors.cream);
    pen.fill("72,64! 79,66! 77,73!", colors.cream);
    pen.fill("80,90! 83,76! 89,88!", colors.cream);
  });
  pen.inked("94,41! 104,44! 106,52 98,53!", colors.accent);
  pen.place({ x: 80, y: 43, stretch: -1, turn: 6 }, () => {
    drawGlare(pen, { x: 0, y: 0, scale: 1.4, iris: colors.brighter });
    pen.brush("-4,-3 10,-11 30,-12", 5.6);
  });
  if (!pen.small) {
    pen.brush("68,57 80,55 91,58", 2.4);
    pen.brush("64,63 76,61 87,62", 2);
    pen.brush("30,60 36,72 34,82", 2.6);
    pen.brush("40,66 46,78 46,88", 2.6);
  }
};
