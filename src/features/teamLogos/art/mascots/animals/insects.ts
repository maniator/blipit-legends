import { drawEyes } from "../parts/eyes";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const bee: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => pen.outline("72,40! 88,14 110,14 112,34 96,50 76,54!", colors.cream));
  pen.bothSides(() => {
    pen.tube("58,16 64,2 74,-2", 3, colors.ink, 0);
    pen.outline(oval(76, -3, 4.6), colors.accent);
  });
  pen.outline("40,92! 60,92! 50,112!", colors.ink);

  const body = mirrored("50,12 70,16 80,36 80,62 68,86 50,96");
  pen.outline(body, colors.brighter);
  pen.inside(body, () => {
    pen.fill("0,60! 100,60! 100,71! 0,71!", colors.ink);
    pen.fill("0,80! 100,80! 100,91! 0,91!", colors.ink);
  });
  drawEyes(pen, { x: 50, y: 34, scale: 1.2, skin: colors.brighter, gap: 8 });
  drawMouth(pen, "grit", { x: 50, y: 50, scale: 0.9 });
};

/** A butterfly with a crown. */
export const butterfly: Drawing = (pen) => {
  const { colors } = pen;
  pen.bothSides(() => {
    const upperWing = "56,44! 66,16 90,2 112,6 116,28 104,50 82,58!";
    pen.outline(upperWing, colors.main);

    const lowerWing = "56,58! 80,54 100,62 100,82 84,98 66,86!";
    pen.outline(lowerWing, colors.main);
    pen.fill("66,42! 76,24 90,14 92,28 84,40!", colors.mainLight);
    pen.fill(
      "90,44! 98,30 98,14 108,16 108,30 100,44!",
      colors.brighter === colors.main ? colors.cream : colors.accent,
    );
    pen.fill("68,64! 84,62 90,72 80,84!", colors.accent);
    if (!pen.small) {
      for (const [x, y] of [
        [106, 40],
        [112, 18],
        [95, 84],
        [97, 70],
      ]) {
        pen.fill(oval(x, y, 2.2), colors.cream);
      }
    }
  });

  const skin = colors.accent === colors.cream ? colors.mainShade : colors.accent;
  pen.outline(mirrored("50,26 64,30 68,46 62,72 50,102!"), skin);
  if (!pen.small) {
    pen.brush("38,72 50,76 62,72", 2.4);
    pen.brush("41,82 50,85 59,82", 2.4);
  }
  drawEyes(pen, {
    x: 50,
    y: 42,
    scale: 1.02,
    skin,
  });
  drawMouth(pen, "smirk", { x: 50, y: 58, scale: 0.8 });

  const crown = "34,27! 29,6! 41,14! 50,1! 59,14! 71,6! 66,27! 50,30";
  pen.outline(crown, colors.gold);
  pen.inside(crown, () => pen.fill("26,0! 40,10! 42,34! 26,34!", colors.goldShade));
};

/** A face on the body, and the tail over the head. */
export const scorpion: Drawing = (pen) => {
  const { colors } = pen;
  pen.tube("64,74 88,66 96,40 84,14 64,4", 11, colors.main);
  if (!pen.small) {
    for (const joint of ["81,64 87,74", "89,50 101,54", "86,32 99,26", "76,14 84,4"]) {
      pen.line(joint, 2.2);
    }
  }
  pen.outline("70,-4! 56,-10 44,0 38,18! 52,14 66,14!", colors.accent);
  if (!pen.small) {
    for (const side of [-1, 1]) {
      for (const [y, footY] of [
        [76, 92],
        [84, 104],
      ]) {
        pen.tube(
          `${50 + side * 22},${y} ${50 + side * 38},${y - 6} ${50 + side * 44},${footY}`,
          4,
          colors.main,
        );
      }
    }
  }
  // Shows only as part of the outline.
  pen.bothSides(() => pen.tube("70,66 84,72 90,64", 0.01, colors.main, 0));

  const body = mirrored("50,32 66,34 78,48 80,68 70,86 50,92");
  pen.outline(body, colors.main);
  pen.inside(body, () => pen.fill("0,20! 36,28! 26,48 28,72 44,96! 0,96!", colors.mainShade));
  pen.tube("24,62 6,60 -2,48", 6, colors.main);
  pen.outline("-2,54! -18,46 -20,28 -8,14! -8,28! 2,12! 10,28 8,46!", colors.accent);
  pen.tube("76,74 92,80 104,72", 6, colors.main);
  pen.outline("98,76! 96,60 102,46! 106,58! 118,48! 122,66 112,80!", colors.accent);
  drawEyes(pen, { x: 50, y: 52, scale: 1.1 });
  drawMouth(pen, "fang", { x: 50, y: 70, scale: 1.1 });
};
