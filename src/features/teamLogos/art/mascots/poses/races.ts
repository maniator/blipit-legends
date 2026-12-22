import { drawDust } from "../parts/effects";
import { drawGlove, drawLimb, drawShoe } from "../parts/limbs";
import { oval } from "../pen/Pen";
import type { Pose } from "./types";

export const zoomer: Pose = {
  mood: "mad",
  mouth: "grin",
  look: [2, 0],
  lean: 11,
  drawBehind: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.leg;
    const { x: armX } = body.arm;
    for (const { height, width, length, color } of [
      { height: -20, width: 5, length: 20, color: colors.accent },
      { height: -7, width: 6, length: 30, color: colors.accentLight },
      { height: 7, width: 5, length: 22, color: colors.accent },
    ]) {
      pen.outline(
        `${-armX - length - 6},${height + 1}! ${-armX + 4},${height - width / 2}! ${-armX + 4},${height + width / 2}!`,
        color,
        0.8,
      );
    }
    drawLimb(pen, `${-x},${y - 3} ${-x - 13},${y + 4} ${-x - 23},${y - 2}`, 4.8);
    drawShoe(pen, { x: -x - 25, y: y - 1, scale: 1.05, turn: 58 });
  },
  drawInFront: (pen, body) => {
    const { x, y } = body.leg;
    const { x: armX, y: armY } = body.arm;
    drawLimb(pen, `${x},${y - 4} ${x + 13},${y} ${x + 15},${y + 9}`, 4.8);
    drawShoe(pen, { x: x + 16, y: y + 10, scale: 1.1, turn: -14 });
    drawLimb(pen, `${armX},${armY} ${armX + 11},${armY + 3} ${armX + 13},${armY - 6}`);
    drawGlove(pen, { x: armX + 13, y: armY - 7, hand: "fist", turn: 12 });
    drawLimb(pen, `${-armX},${armY + 2} ${-armX - 9},${armY + 9} ${-armX - 1},${armY + 14}`);
    drawGlove(pen, { x: -armX, y: armY + 14, hand: "fist", turn: 85 });
    drawDust(pen, { x: -armX - 4, y: y + 17, scale: 0.8 });
  },
};

export const scooter: Pose = {
  mood: "mad",
  mouth: "grin",
  look: [2, 0],
  drawBehind: (pen, body) => {
    const { x, y } = body.leg;
    drawLimb(pen, `${-x},${y - 3} ${-x - 10},${y + 3} ${-x - 21},${y + 2}`, 4.8);
    drawShoe(pen, { x: -x - 22, y: y + 2, turn: 62 });
  },
  drawInFront: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.leg;
    const { x: armX, y: armY } = body.arm;
    const deck = y + 16;
    const frontX = armX + 15;
    drawLimb(pen, `${x - 7},${y - 3} ${x - 6},${deck - 9}`, 4.8);
    pen.tube(`${frontX + 4},${deck + 3} ${frontX - 3},${armY + 3}`, 4.2, colors.cream);
    pen.tube(
      `${frontX - 12},${armY} ${frontX - 3},${armY + 3} ${frontX + 6},${armY + 1}`,
      4,
      colors.ink,
      0,
    );
    pen.outline(
      `${-armX - 4},${deck - 1}! ${armX + 6},${deck - 1}! ${frontX + 1},${deck - 8}! ${frontX + 5},${deck - 3}! ${armX + 9},${deck + 5}! ${-armX - 4},${deck + 5}!`,
      colors.accent,
    );
    drawShoe(pen, { x: x - 6, y: deck - 8.6, scale: 0.92 });
    for (const wheelX of [-armX - 6, frontX + 6]) {
      pen.outline(oval(wheelX, deck + 6, 8), colors.ink);
      pen.inked(oval(wheelX, deck + 6, 4), colors.cream);
    }
    drawLimb(pen, `${armX},${armY - 1} ${armX + 7},${armY + 3} ${frontX - 7},${armY + 3}`);
    drawGlove(pen, { x: frontX - 5, y: armY + 4, hand: "fist", turn: 60, scale: 0.95 });
    drawLimb(pen, `${-armX},${armY} ${-armX - 10},${armY + 2} ${-armX - 11},${armY - 8}`);
    drawGlove(pen, { x: -armX - 11, y: armY - 9, hand: "fist", turn: -10 });
    if (!pen.small) {
      for (const [index, length] of [
        [0, 16],
        [1, 24],
        [2, 14],
      ]) {
        pen.outline(
          `${-armX - 20 - length},${armY + 12 + index * 9}! ${-armX - 18},${armY + 10.4 + index * 9}! ${-armX - 18},${armY + 13.6 + index * 9}!`,
          index % 2 ? colors.mainLight : colors.accent,
          0.7,
        );
      }
    }
  },
};
