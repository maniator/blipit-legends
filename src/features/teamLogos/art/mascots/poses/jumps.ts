import { drawGlove, drawLimb, drawShoe } from "../parts/limbs";
import { lightnessOf } from "../pen/color";
import { oval } from "../pen/Pen";
import type { Pose } from "./types";

export const bouncer: Pose = {
  mood: "wide",
  mouth: "grin",
  look: [0, 2],
  drawBehind: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.leg;
    pen.tube(`0,${y - 4} 0,${y + 13}`, 4, colors.cream);
    for (const coil of [14, 20.4, 26.8]) {
      pen.outline(
        `-8,${y + coil + 3.4}! -9,${y + coil} 8,${y + coil - 2}! 9,${y + coil + 2}`,
        colors.accentLight,
        0.8,
      );
    }
    pen.outline(`-7,${y + 33}! 7,${y + 33}! 6,${y + 39}! -6,${y + 39}!`, colors.ink);
    for (const side of [-1, 1]) {
      drawLimb(
        pen,
        `${side * x},${y - 3} ${side * (x + 7)},${y + 3} ${side * (x + 3)},${y + 8}`,
        4,
      );
      drawShoe(pen, { x: side * (x + 1), y: y + 7, scale: 0.8, turn: side * -8, flip: side < 0 });
    }
    if (!pen.small) {
      for (const side of [-1, 1]) {
        pen.tube(
          `${side * 15},${y + 39} ${side * 23},${y + 35} ${side * 27},${y + 27}`,
          2.4,
          colors.accent,
        );
        pen.tube(
          `${side * 24},${y + 41} ${side * 32},${y + 36} ${side * 35},${y + 29}`,
          2.4,
          colors.mainLight,
        );
      }
    }
  },
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    for (const side of [-1, 1]) {
      drawLimb(pen, `${side * x},${y} ${side * (x + 11)},${y + 1} ${side * (x + 12)},${y - 10}`);
      drawGlove(pen, {
        x: side * (x + 12),
        y: y - 11,
        hand: "open",
        turn: side * 14,
        flip: side < 0,
      });
    }
  },
};

export const hopper: Pose = {
  mood: "wide",
  mouth: "nibble",
  look: [0, 1],
  hasEars: true,
  drawBehind: (pen, body) => {
    const { colors } = pen;
    const { x: topX, y: topY } = body.top;
    const { x, y } = body.leg;
    const scale = pen.small ? 0.8 : 1;
    for (const side of [-1, 1]) {
      pen.place({ x: topX + side * 8, y: topY + 7, turn: side === 1 ? 26 : -9, scale }, () => {
        const ear = "-6,2! -8.6,-14 -5,-31 0,-36 5,-31 8.6,-14 6,2!";
        pen.outline(ear, colors.cream);
        pen.fill("-2.4,0! -4,-14 -2,-26 0,-29 2,-26 4,-14 2.4,0!", colors.accent);
      });
    }
    if (pen.small) {
      return;
    }
    for (const side of [-1, 1]) {
      drawLimb(
        pen,
        `${side * x},${y - 3} ${side * (x + 9)},${y + 3} ${side * (x + 2)},${y + 9}`,
        5,
      );
      pen.place({ x: side * (x + 3), y: y + 9, stretch: side, turn: side * 8 }, () => {
        const foot = "-7,0 -2,-5 6,-4 18,-1 22,5 17,9 -2,9 -7,6";
        pen.outline(foot, colors.cream);
        pen.line("16,2 17,5", 1.4);
        pen.line("12,1.4 13,4.6", 1.4);
      });
    }
    pen.tube(`${-x - 32},${y + 16} ${-x - 27},${y + 4} ${-x - 18},${y}`, 2.6, colors.accent);
    pen.tube(`${x + 32},${y + 16} ${x + 30},${y + 6} ${x + 24},${y}`, 2.6, colors.accent);
    pen.outline(oval(0, y + 24, 20, 3.4), colors.mainLight);
  },
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    for (const side of [-1, 1]) {
      drawLimb(pen, `${side * x},${y - 1} ${side * (x + 9)},${y + 2} ${side * (x + 9)},${y - 8}`);
      drawGlove(pen, { x: side * (x + 9), y: y - 9, hand: "fist", turn: side * 8, flip: side < 0 });
    }
  },
};

export const launcher: Pose = {
  mood: "mad",
  mouth: "grin",
  look: [1, -2],
  lean: 9,
  drawBehind: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.leg;
    const armX = body.arm.x;
    for (const side of [-1, 1]) {
      pen.place({ x: side * (armX - 1), y: y - 20 }, () => {
        pen.outline(
          "-7,17! 7,17! 11,30 5,38! 3,34! 0,48! -4,35! -7,39! -10,29",
          colors.brighter === colors.main && lightnessOf(colors.accent) < 0.5
            ? "#ffb52e"
            : colors.accent,
        );
        pen.fill("-4,18! 4,18! 5,27 0,38! -5,27", colors.cream);
        pen.outline("-8,-14! 0,-24! 8,-14! 8,18! -8,18!", colors.cream);
        pen.fill("-8,-14! -2,-22! -2,18! -8,18!", colors.creamShade);
        pen.outline("-8,-13! 0,-25! 8,-13!", colors.accent);
        pen.outline("-8.6,9! 8.6,9! 9.6,19! -9.6,19!", colors.accent);
      });
    }
    for (const side of [-1, 1]) {
      drawLimb(pen, `${side * (x - 2)},${y - 3} ${side * (x - 1)},${y + 9}`);
      drawShoe(pen, {
        x: side * (x - 1.6),
        y: y + 11,
        scale: 0.86,
        turn: side * 16,
        flip: side < 0,
      });
    }
  },
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    drawLimb(pen, `${x},${y} ${x + 10},${y - 3} ${x + 13},${y - 22}`, 5);
    drawGlove(pen, { x: x + 13, y: y - 23, hand: "fist", turn: 6, scale: 1.2 });
    drawLimb(pen, `${-x},${y} ${-x - 10},${y + 5} ${-x - 2},${y + 12}`);
    drawGlove(pen, { x: -x - 1, y: y + 12, hand: "fist", turn: 80 });
  },
};
