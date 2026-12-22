import { drawBittenBall } from "../parts/gear";
import { drawBoot, drawGlove, drawLimb } from "../parts/limbs";
import { oval } from "../pen/Pen";
import { drawLegs } from "./legs";
import type { Pose } from "./types";

export const nibbler: Pose = {
  mood: "mad",
  mouth: "nibble",
  look: [1, 3],
  drawBehind: (pen, body) => drawLegs(pen, body),
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    drawLimb(pen, `${-x},${y} ${-x - 9},${y + 8} ${-x - 3},${y + 16}`);
    drawGlove(pen, { x: -x - 1, y: y + 17, hand: "fist", turn: 80, scale: 0.95 });

    const ballX = x + 13;
    const ballY = y - 13;
    drawLimb(pen, `${x},${y + 2} ${x + 11},${y + 6} ${ballX + 1},${ballY + 13}`);
    drawBittenBall(pen, { x: ballX, y: ballY - 1, radius: 11.5 });
    drawGlove(pen, { x: ballX - 1, y: ballY + 15, hand: "fist", scale: 0.95 });
  },
};

export const stomper: Pose = {
  mood: "mad",
  mouth: "grit",
  look: [0, 2],
  drawBehind: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.leg;
    drawLimb(pen, `${-x},${y - 3} ${-x - 3},${y + 7}`, 5);
    drawBoot(pen, { x: -x - 3, y: y + 8, scale: 0.84, flip: true });
    if (!pen.small) {
      pen.tube(`${-x - 28},${y + 30} ${-x - 33},${y + 23}`, 2.6, colors.accent);
      pen.tube(`${-x - 27},${y + 36} ${-x - 35},${y + 34}`, 2.6, colors.accent);
    }
  },
  drawInFront: (pen, body) => {
    const { x, y } = body.leg;
    const { x: armX, y: armY } = body.arm;
    drawLimb(pen, `${x},${y - 4} ${x + 13},${y - 7} ${x + 15},${y - 1}`, 5);
    drawBoot(pen, { x: x + 15, y, scale: 1.02, turn: -20 });
    drawLimb(pen, `${-armX},${armY - 2} ${-armX - 10},${armY + 4} ${-armX - 8},${armY - 7}`);
    drawGlove(pen, { x: -armX - 8, y: armY - 8, hand: "fist", turn: -10, scale: 1.05 });
    drawLimb(pen, `${armX},${armY - 4} ${armX + 10},${armY - 4} ${armX + 9},${armY - 14}`);
    drawGlove(pen, { x: armX + 9, y: armY - 15, hand: "fist", turn: 10, scale: 1.05 });
  },
};

export const paddler: Pose = {
  mood: "mad",
  mouth: "grin",
  look: [1, 1],
  drawInFront: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.arm;
    const rim = body.leg.y - 8;
    const canoe = `${-x - 19},${rim - 7}! ${-x - 8},${rim + 2} 0,${rim + 4} ${x + 8},${rim + 2} ${x + 19},${rim - 7}! ${x + 19},${rim + 7} ${x + 6},${rim + 19} 0,${rim + 20} ${-x - 6},${rim + 19} ${-x - 19},${rim + 7}`;
    pen.outline(canoe, colors.accent);
    pen.inside(canoe, () => {
      pen.fill(
        `${-x - 25},${rim + 9}! 0,${rim + 15} ${x + 25},${rim + 9}! ${x + 25},${rim + 25}! ${-x - 25},${rim + 25}!`,
        colors.accentShade,
      );
      pen.line(
        `${-x - 18},${rim - 2} ${-x - 6},${rim + 7} 0,${rim + 8.4} ${x + 6},${rim + 7} ${x + 18},${rim - 2}`,
        2.4,
        colors.cream,
      );
    });
    pen.place({ x: x + 8, y: y + 8, turn: 24 }, () => {
      pen.tube("0,-30 0,22", 3.4, colors.doughLight);
      pen.outline("-2,18! 2,18! 6.6,26 6,38 0,42 -6,38 -6.6,26", colors.dough);
      pen.outline(oval(0, -31, 4, 2.4), colors.dough);
    });
    drawLimb(pen, `${-x},${y} ${-x - 3},${y + 9} ${-x + 12},${y + 7}`);
    drawLimb(pen, `${x - 1},${y - 3} ${x + 7},${y - 9} ${x + 15},${y - 9}`);
    drawGlove(pen, { x: x + 19, y: y - 10, hand: "fist", turn: 70 });
    drawLimb(pen, `${-x + 4},${y + 9} 0,${y + 14} ${x - 6},${y + 12}`);
    drawGlove(pen, { x: x - 5, y: y + 13, hand: "fist", turn: 70 });
    pen.place({ y: 8 }, () => {
      const water = `${-x - 26},${rim + 13}! ${-x - 18},${rim + 9} ${-x - 10},${rim + 15}! ${-x},${rim + 10} ${-x + 9},${rim + 16}! 0,${rim + 11} 9,${rim + 16}! ${x - 6},${rim + 10} ${x + 6},${rim + 15}! ${x + 15},${rim + 9} ${x + 26},${rim + 13}! ${x + 20},${rim + 24} 0,${rim + 28} ${-x - 20},${rim + 24}`;
      pen.outline(water, colors.cream);
      pen.inside(water, () =>
        pen.fill(
          `${-x - 30},${rim + 20}! ${-x - 10},${rim + 22} 0,${rim + 19} 14,${rim + 23} ${x + 30},${rim + 18}! ${x + 30},${rim + 32}! ${-x - 30},${rim + 32}!`,
          colors.mainLight,
        ),
      );
    });
  },
};
