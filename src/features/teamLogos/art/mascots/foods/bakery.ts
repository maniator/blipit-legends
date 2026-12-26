import { lightnessOf } from "../pen/color";
import { mirrored, oval } from "../pen/Pen";
import type { Food } from "./types";

export const donut: Food = {
  skin: "main",
  face: { x: 0, y: -3, scale: 0.98 },
  arm: { x: 27, y: 4 },
  leg: { x: 10, y: 25 },
  top: { x: 0, y: -24 },
  mouthInHole: true,
  draw: (pen) => {
    const { colors } = pen;
    const ring = oval(0, 0, 29, 27.5);
    pen.outline(ring, colors.dough);
    pen.inside(ring, () =>
      pen.fill("-32,2! -24,14 -4,24 32,10! 32,32! -32,32!", colors.doughShade),
    );

    const icing =
      "0,-26.4 16,-23 26,-12 27,2 24,8 19,5 15,12 9,17 4,13.6 -3,19 -9,18 -13,13 -18,14 -22,7 -26,5 -26.6,-8 -17,-22";
    pen.inked(icing, colors.main);
    pen.inside(icing, () =>
      pen.fill("-30,-30! -10,-28! -23,-12 -22,4 -18,16! -32,18!", colors.mainShade),
    );
    if (!pen.small) {
      for (const [x, y, turn, light] of [
        [-14, -15, 40, 0],
        [13, -19, -30, 1],
        [21, -9, 70, 0],
        [-21, -5, -20, 1],
        [-9, -22, -60, 1],
        [16, -11.6, 20, 0],
        [-20, 3, 80, 0],
        [21, 1, -40, 1],
        [0, -22, 10, 1],
      ]) {
        pen.place({ x, y, turn }, () =>
          pen.line("-1.7,0 1.7,0", 2.4, light ? colors.cream : colors.accent),
        );
      }
    }
  },
};

export const waffle: Food = {
  skin: "main",
  face: { x: 0, y: 2, scale: 1 },
  arm: { x: 27, y: 3 },
  leg: { x: 11, y: 26 },
  top: { x: 0, y: -28 },
  draw: (pen) => {
    const { colors } = pen;
    pen.place({ turn: -5 }, () => {
      const body =
        "-24,-29! -8,-27 8,-29 24,-27! 29,-22! 27,-8 29,8 27,23! 23,28! 8,26.4 -8,28 -23,26! -28,22! -26,8 -28,-8 -28.6,-24!";
      pen.outline(body, colors.main);
      pen.inside(body, () => {
        for (const x of [-21, -7, 7, 21]) {
          for (const y of [-21, -7, 7, 21]) {
            pen.fill(
              `${x - 5.2},${y - 5.2}! ${x + 5.2},${y - 5.2}! ${x + 5.2},${y + 5.2}! ${x - 5.2},${y + 5.2}!`,
              colors.mainShade,
            );
            if (!pen.small) {
              pen.fill(
                `${x - 5.2},${y + 5.2}! ${x - 2},${y + 2.6}! ${x + 5.2},${y + 2.6}! ${x + 5.2},${y + 5.2}!`,
                colors.mainLight,
              );
            }
          }
        }
      });

      const syrup =
        "-31,-34! 31,-34! 30,-16 25,-7 20,-13 14,-18 6,-19 -4,-19 -11,-17 -14,-7 -19,-5 -22,-14 -30,-17!";
      pen.inside(body, () => pen.inked(syrup, colors.accent));
      pen.outline("-9,-29! 6,-33! 13,-25! -2,-20!", colors.cream);
      pen.outline("-9,-29! -2,-20! -2,-16! -9,-24.6!", colors.creamShade);
      pen.outline("-2,-20! 13,-25! 13,-21! -2,-16!", colors.creamShade);
    });
  },
};

export const muffin: Food = {
  skin: "main",
  face: { x: 0, y: -8, scale: 0.95 },
  arm: { x: 27, y: 8 },
  leg: { x: 9, y: 27 },
  top: { x: 0, y: -29 },
  draw: (pen) => {
    const { colors } = pen;
    const wrapper = mirrored("0,6 24,4! 18,27! 0,29", 0);
    pen.outline(wrapper, colors.accent);
    pen.inside(wrapper, () => {
      pen.fill("-30,0! -14,0! -10,32! -30,32!", colors.accentShade);
      for (const x of [-14, -7, 0, 7, 14]) {
        pen.line(`${x * 1.12},4 ${x * 0.86},30`, 1.7);
      }
    });

    const top =
      "0,-32 15,-29 27,-19 32,-6 31,5 24,9 17,6 9,10 0,7 -9,10 -17,6 -24,9 -31,5 -32,-6 -27,-19 -15,-29";
    pen.outline(top, colors.main);
    pen.inside(top, () =>
      pen.fill("-36,-36! -10,-36! -24,-18 -25,0 -20,14! -36,14!", colors.mainShade),
    );
    if (!pen.small) {
      for (const [x, y, radius] of [
        [-17, -19, 3.4],
        [18, -19, 3.4],
        [1, -27, 3.2],
        [25, -6, 3],
        [-26, -5, 3],
      ]) {
        pen.inked(
          oval(x, y, radius),
          lightnessOf(colors.main) < 0.5 ? colors.accentLight : colors.ink,
          0.4,
        );
      }
    }
  },
};

export const cupcake: Food = {
  skin: "accent",
  face: { x: 0, y: 7, scale: 0.88 },
  arm: { x: 24, y: 4 },
  leg: { x: 9, y: 26 },
  top: { x: 0, y: -44 },
  draw: (pen) => {
    const { colors } = pen;
    const wrapper = mirrored("0,-6 27,-9! 20,26! 0,28", 0);
    pen.outline(wrapper, colors.accent);
    pen.inside(wrapper, () => {
      pen.fill("-32,-12! -19,-12! -13,30! -32,30!", colors.accentShade);
      for (const x of [-21, -12, 12, 21]) {
        pen.line(`${x * 1.1},-8 ${x * 0.86},30`, 1.6, colors.accentShade);
      }
    });
    pen.outline(
      "-29,-9 -31,-17 -22,-21! -24,-29 -14,-32! -13,-40 -4,-46! 0,-49 5,-46 13,-41 14,-32! 24,-29 22,-21! 31,-17 29,-9 21,-5 14,-8 7,-4 0,-7 -7,-4 -14,-8 -21,-5",
      colors.main,
    );
    pen.fill(
      "-28,-11 -29,-17 -21,-20 -22,-27 -13,-31 -11,-39 -6,-42 -8,-30 -14,-20 -18,-9",
      colors.mainShade,
    );
    pen.brush("-21,-21 -4,-16 17,-20", 2.4);
    pen.brush("-13,-32 0,-28 11,-31.6", 2.2);
    pen.outline(oval(1, -49, 5.6), colors.accent === colors.cream ? colors.main : colors.accent);
    if (!pen.small) {
      pen.fill(oval(-0.6, -50.8, 1.6), colors.cream);
      for (const [x, y, turn] of [
        [-17, -14, 40],
        [4, -13, -30],
        [20, -13, 20],
        [-6, -24, -20],
        [12, -24, 50],
        [3, -36, 20],
      ]) {
        pen.place({ x, y, turn }, () => pen.line("-1.7,0 1.7,0", 2.3, colors.cream));
      }
    }
  },
};
