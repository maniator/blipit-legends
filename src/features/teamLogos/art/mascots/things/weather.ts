import { drawLightningBolt } from "../parts/effects";
import { drawEyes } from "../parts/eyes";
import { drawBall, drawBat } from "../parts/gear";
import { drawGlove, drawLimb } from "../parts/limbs";
import { drawMouth } from "../parts/mouths";
import { lightnessOf } from "../pen/color";
import { oval } from "../pen/Pen";
import type { Drawing } from "../types";

/** The spiral of a hurricane. */
export const cyclone: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ x: 50, y: 50 }, () => {
    for (let arm = 0; arm < 4; arm++) {
      pen.place({ turn: arm * 90 }, () =>
        pen.outline(
          "-26,-14! -8,-40 24,-48 52,-34! 36,-34 30,-20 28,4!",
          arm % 2 ? colors.accent : colors.main,
        ),
      );
    }

    const eye = oval(0, 0, 33);
    pen.outline(eye, colors.main);
    pen.inside(eye, () =>
      pen.fill("-40,-40! -14,-40! -26,-8 -12,24 18,34! -40,40!", colors.mainShade),
    );
    if (!pen.small) {
      pen.brush("-26,-14 -8,-28 16,-26", 2.6, colors.mainLight);
    }
  });
  drawEyes(pen, { x: 50, y: 44, scale: 1.2 });
  drawMouth(pen, "fang", { x: 50, y: 62, scale: 1.2 });
};

// From the ground up, so that each band covers the one below it.
const TORNADO_BANDS = [
  { x: 56, y: 90, radius: 7, height: 8 },
  { x: 50, y: 77, radius: 14, height: 8 },
  { x: 54, y: 62, radius: 23, height: 9 },
  { x: 49, y: 45, radius: 32, height: 10 },
  { x: 53, y: 26, radius: 40, height: 11 },
  { x: 50, y: 6, radius: 46, height: 11 },
];

export const tornado: Drawing = (pen) => {
  const { colors } = pen;
  for (const [index, { x, y, radius, height }] of TORNADO_BANDS.entries()) {
    const top = `${x - radius},${y - 4} ${x},${y - height * 0.8} ${x + radius},${y - 6}`;
    const bottom = `${x + radius * 0.4},${y + height + 5} ${x - radius * 0.5},${y + height + 4}`;
    pen.outline(
      `${top} ${x + radius + 3},${y + 4} ${bottom} ${x - radius - 2},${y + 4}`,
      index % 2 ? colors.main : colors.accent,
    );
  }
  if (!pen.small) {
    pen.brush("14,2 40,-3 74,-3", 2.6, colors.mainLight);
    drawBall(pen, { x: 104, y: 54, radius: 9 });
    pen.place({ x: -2, y: 58, turn: -50 }, () =>
      drawBat(pen, { x: 0, y: 14, length: 34, turn: 0 }),
    );
  }
  drawEyes(pen, { x: 51, y: 31, scale: 1.35, skin: colors.main });
  drawMouth(pen, "grin", { x: 51, y: 52, scale: 1.1 });
};

export const stormCloud: Drawing = (pen) => {
  const { colors } = pen;
  if (!pen.small) {
    drawLightningBolt(pen, { x: 28, y: 96, scale: 1.15, turn: 8 });
    drawLightningBolt(pen, { x: 74, y: 96, scale: 1.15, turn: -6 });
  }
  drawLightningBolt(pen, { x: 50, y: 94, scale: 1.35 });

  const puffs = [
    oval(24, 46, 20),
    oval(42, 28, 22),
    oval(66, 30, 20),
    oval(80, 50, 18),
    oval(50, 54, 26),
  ];
  pen.merge(puffs, colors.main);
  pen.fill("8,52 12,66 30,70 50,76 70,72 90,64 94,52 80,60 50,64 24,60", colors.mainShade);
  pen.brush("30,22 40,14 52,14", 3, colors.mainLight);
  drawEyes(pen, { x: 50, y: 40, scale: 1.35 });
  drawMouth(pen, "grit", { x: 50, y: 60, scale: 1.1 });
};

export const lightning: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline("66,-14! 14,46! 40,50! 20,112! 90,38! 62,34! 92,-14!", colors.accent, 0);

  const bolt = "60,-10! 12,50! 38,54! 22,108! 88,42! 62,38! 88,-10!";
  pen.outline(bolt, colors.main);
  pen.inside(bolt, () =>
    pen.fill("60,-14! 66,-14! 28,44! 48,50! 24,112! 0,112! 0,40!", colors.mainShade),
  );
  drawEyes(pen, { x: 56, y: 28, scale: 0.94 });
  drawMouth(pen, "grit", { x: 52, y: 47, scale: 0.85 });
  if (!pen.small) {
    drawLimb(pen, "76,46 92,54 98,40");
    drawGlove(pen, { x: 98, y: 39, hand: "fist", turn: 10, scale: 1.2 });
    drawLimb(pen, "30,56 12,62 6,76");
    drawGlove(pen, { x: 6, y: 77, hand: "fist", turn: 190, scale: 1.2 });
  }
};

export const flame: Drawing = (pen) => {
  const { colors } = pen;
  const fire =
    "50,-10! 58,10 72,16 74,2! 90,24 92,42 98,34! 102,62 88,90 66,102 50,104 32,102 10,88 0,62 6,38! 14,46 14,24 28,8! 30,20 42,14";
  pen.outline(fire, colors.main);
  pen.inside(fire, () => pen.fill("-6,30! 12,30! 16,64 30,88 54,110! -6,110!", colors.mainShade));

  const darkAccentHeart = colors.brighter === colors.main ? colors.mainLight : colors.gold;
  const heart = lightnessOf(colors.accent) < 0.5 ? darkAccentHeart : colors.accent;
  pen.inked(
    "50,20! 58,34 70,36 72,30! 84,52 84,74 70,92 50,96 30,92 16,74 18,52 26,40! 32,46 42,36",
    heart,
  );
  drawEyes(pen, { x: 50, y: 55, scale: 1.25, skin: heart });
  drawMouth(pen, "fang", { x: 50, y: 74, scale: 1.25 });
};
