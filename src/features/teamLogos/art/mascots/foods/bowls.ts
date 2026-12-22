import { mirrored, oval } from "../pen/Pen";
import type { Food } from "./types";

/** A bowl with a shrimp, sausage and okra. */
export const gumbo: Food = {
  skin: "main",
  face: { x: 0, y: 4, scale: 0.98 },
  arm: { x: 30, y: -2 },
  leg: { x: 9, y: 26 },
  top: { x: 0, y: -34 },
  draw: (pen) => {
    const { colors } = pen;
    const soup = oval(0, -13, 30, 7.5);
    pen.outline(
      "-13,-14! -20,-20 -21,-30 -13,-36 -5,-33 -4,-27! -8,-28 -12,-27 -12,-22 -7,-17 -4,-14!",
      colors.accent,
    );
    pen.line("-20,-24 -14,-24", 1.4);
    pen.line("-18,-31 -13.6,-28", 1.4);
    pen.outline("-5,-33! 1,-38 1,-31! 3,-27 -4,-27!", colors.accentLight);
    pen.outline(oval(8, -20, 7.4, 8.4), colors.dough);
    pen.fill(oval(8, -20, 4, 4.8), colors.doughShade);
    pen.outline("17,-14! 18,-26 25,-34! 27,-24 25,-13!", colors.mainLight);
    pen.outline(soup, colors.doughShade);

    const bowl = mirrored("0,-7 20,-9 31,-14! 31,2 22,17 12,22! 0,23", 0);
    pen.outline(bowl, colors.main);
    pen.inside(bowl, () =>
      pen.fill("-34,-16! -26,-10! -24,6 -12,20 6,24! -34,30!", colors.mainShade),
    );
    pen.outline(mirrored("0,-5.6 20,-8 31,-14.6 33.6,-12! 30,-6 20,-2.4 0,0", 0), colors.mainLight);
    pen.outline(mirrored("0,21 13,20.4! 15,26! 0,27", 0), colors.mainShade);
  },
};

/** A bowl with an egg and chopsticks. */
export const noodle: Food = {
  skin: "main",
  face: { x: 0, y: 6, scale: 0.94 },
  arm: { x: 30, y: -2 },
  leg: { x: 9, y: 25 },
  top: { x: -2, y: -30 },
  draw: (pen) => {
    const { colors } = pen;
    pen.tube("16,-20 30,-46", 3.2, colors.accent);
    pen.tube("21,-19 38,-42", 3.2, colors.accent);
    pen.outline(
      "-28,-9! -30,-18 -24,-26 -14,-28 -6,-33 6,-33 14,-28 24,-26 30,-18 28,-9!",
      colors.doughShade,
    );
    for (const noodles of [
      "-26,-8 -29,-18 -22,-25 -15,-20 -17,-8",
      "-19,-22 -15,-30 -6,-29 -4,-20 -8,-8",
      "-9,-28 -3,-36 7,-34 8,-24 2,-18 1,-8",
      "5,-30 13,-32 18,-25 13,-17 13,-8",
      "16,-26 25,-26 29,-18 25,-8",
    ]) {
      pen.tube(noodles, 4.6, colors.doughLight, 0.75);
    }
    if (!pen.small) {
      pen.outline(oval(-13, -15, 7.4, 6.8), colors.cream, 0.8);
      pen.fill(oval(-13, -14.6, 3.6, 3.2), colors.dough);
    }

    const bowl = mirrored("0,-8 20,-10 32,-14! 31,2 22,17 13,21! 0,22", 0);
    pen.outline(bowl, colors.main);
    pen.inside(bowl, () =>
      pen.fill("-36,-16! -27,-10! -25,6 -13,19 6,24! -36,30!", colors.mainShade),
    );
    pen.outline(mirrored("0,-7 20,-9.4 32,-15 34.4,-12! 30,-6.6 20,-3.6 0,-1.4", 0), colors.accent);
    pen.outline(mirrored("0,20 13,19.6! 14.6,25! 0,26", 0), colors.mainShade);
    if (!pen.small) {
      pen.tube("20,-15 21,-2 26,2 24,8", 4.2, colors.doughLight, 0.75);
      pen.tube("-23,-15 -25,-4 -22,1", 4.2, colors.doughLight, 0.75);
    }
  },
};

export const cocoa: Food = {
  skin: "main",
  face: { x: 0, y: 1, scale: 0.96 },
  arm: { x: 27, y: 8 },
  leg: { x: 9, y: 27 },
  top: { x: 0, y: -32 },
  draw: (pen) => {
    const { colors } = pen;
    pen.tube("22,-9 39,-11 38,10 20,13", 6.4, colors.main);
    if (!pen.small) {
      pen.tube("-10,-36 -14,-42 -8,-48 -12,-55", 3.6, colors.cream);
      pen.tube("8,-38 4,-44 10,-50 6,-57", 3.6, colors.cream);
    }
    pen.outline(oval(0, -21, 26, 8), colors.doughShade);
    pen.place({ turn: -14, x: -10, y: -27 }, () => {
      pen.outline("-8,-7! 8,-7! 8,7! -8,7!", colors.cream);
      pen.fill("-8,-7! -4,-7! -4,7! -8,7!", colors.creamShade);
    });
    pen.place({ turn: 12, x: 9, y: -26 }, () => {
      pen.outline("-7.4,-6.4! 7.4,-6.4! 7.4,6.4! -7.4,6.4!", colors.cream);
      pen.fill("-7.4,-6.4! -3.4,-6.4! -3.4,6.4! -7.4,6.4!", colors.creamShade);
    });

    const mug = "-26,-21! -14,-14.6 0,-13 14,-14.6 26,-21! 25,18 21,27! 0,29 -21,27! -25,18";
    pen.outline(mug, colors.main);
    pen.inside(mug, () => {
      pen.fill("-30,-26! -17,-26! -16,32! -30,32!", colors.mainShade);
      pen.inked("-30,17! 0,22 30,17! 30,24! 0,28 -30,24!", colors.accent);
    });
  },
};

export const popcorn: Food = {
  skin: "main",
  face: { x: 0, y: 9, scale: 0.84 },
  arm: { x: 25, y: 4 },
  leg: { x: 9, y: 27 },
  top: { x: 0, y: -38 },
  draw: (pen) => {
    const { colors } = pen;
    for (const [x, y, radius] of [
      [-20, -19, 9],
      [20, -19, 9],
      [-9, -27, 9.4],
      [10, -28, 9.4],
      [0, -36, 8],
      [0, -20, 9],
      [-26, -11, 6],
      [26, -11, 6],
    ]) {
      pen.outline(oval(x, y, radius), colors.cream);
      pen.fill(oval(x - 1.6, y + 2, radius * 0.42), colors.creamShade);
    }

    const box = mirrored("0,-10 28,-14! 20,28! 0,30", 0);
    pen.outline(box, colors.main);
    pen.inside(box, () => {
      for (const x of [-24, 24]) {
        pen.fill(
          `${x - 5},-18! ${x + 5},-18! ${x * 0.76 + 4},34! ${x * 0.76 - 4},34!`,
          colors.cream,
        );
      }
      pen.fill("-10,-18! -16,-18! -11,34! -7,34!", colors.mainShade);
      pen.fill("16,-18! 10,-18! 7,34! 11,34!", colors.mainShade);
    });
    pen.outline(mirrored("0,-12 29,-16 29.6,-10! 0,-6", 0), colors.accent);
  },
};
