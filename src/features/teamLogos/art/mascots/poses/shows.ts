import { drawDoubleNote, drawNote } from "../parts/effects";
import { drawBall, drawBat } from "../parts/gear";
import { drawGlove, drawLimb, drawShoe } from "../parts/limbs";
import { drawLegs } from "./legs";
import type { Pose } from "./types";

export const juggler: Pose = {
  mood: "up",
  mouth: "tongue",
  look: [0, -3],
  drawBehind: (pen, body) => drawLegs(pen, body),
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    const top = body.top.y;
    drawLimb(pen, `${-x},${y} ${-x - 11},${y + 3} ${-x - 12},${y - 8}`);
    drawGlove(pen, { x: -x - 12, y: y - 9, hand: "open", turn: -14 });
    drawLimb(pen, `${x},${y} ${x + 11},${y + 1} ${x + 13},${y - 12}`);
    drawGlove(pen, { x: x + 13, y: y - 13, hand: "open", turn: 14 });
    drawBall(pen, { x: -x - 15, y: y - 35, radius: 8.4, turn: 30 });
    drawBall(pen, { x: -x + 3, y: top - 17, radius: 8.4, turn: -20 });
    drawBall(pen, { x: x + 4, y: top - 13, radius: 8.4, turn: 60 });
    drawBall(pen, { x: x + 18, y: y - 41, radius: 8.4, turn: 0 });
  },
};

export const whistler: Pose = {
  mood: "up",
  mouth: "whistle",
  look: [2.6, -1.6],
  mouthShift: 4,
  drawBehind: (pen, body) => drawLegs(pen, body),
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    drawLimb(pen, `${-x},${y} ${-x - 10},${y + 5} ${-x - 1},${y + 13}`);
    drawGlove(pen, { x: -x - 1, y: y + 13, hand: "fist", turn: 70, scale: 0.95 });
    drawLimb(pen, `${x},${y + 2} ${x + 9},${y + 6} ${x + 12},${y - 3}`);
    drawGlove(pen, { x: x + 12, y: y - 4, hand: "point", turn: 18 });
    drawDoubleNote(pen, { x: x + 14, y: y - 27, scale: 1.05, turn: 8 });
    drawNote(pen, { x: -x - 6, y: y - 22, scale: 0.95, turn: -14 });
  },
};

export const twirler: Pose = {
  mood: "odd",
  mouth: "open",
  look: [0, 0],
  drawBehind: (pen, body) => {
    const { colors } = pen;
    const y = body.leg.y - 7;
    for (const [index, [shift, drop, radius]] of [
      [0, 0, 30],
      [4, 10, 23],
      [-3, 19, 16],
      [2, 27, 9.6],
      [0, 34, 4],
    ].entries()) {
      pen.outline(
        `${shift - radius},${y + drop}! ${shift - radius * 0.4},${y + drop + 5.6} ${shift + radius * 0.5},${y + drop + 5} ${shift + radius + 2},${y + drop - 3}! ${shift + radius + 4},${y + drop + 4} ${shift + radius * 0.6},${y + drop + 11.6} ${shift - radius * 0.4},${y + drop + 11.6} ${shift - radius - 2},${y + drop + 6}`,
        index % 2 ? colors.cream : colors.accent,
      );
    }
  },
  drawInFront: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.arm;
    drawLimb(pen, `${-x},${y} ${-x - 12},${y + 3} ${-x - 16},${y - 6}`);
    drawGlove(pen, { x: -x - 16, y: y - 7, hand: "open", turn: -30, flip: true });
    drawLimb(pen, `${x},${y - 2} ${x + 14},${y} ${x + 18},${y - 15}`);
    drawBat(pen, { x: x + 13, y: y - 6, length: 60, turn: 34 });
    drawGlove(pen, { x: x + 18, y: y - 15, hand: "fist", turn: -10, scale: 1.1 });
    if (!pen.small) {
      pen.tube(`${x + 4},${y - 44} ${x + 14},${y - 54} ${x + 27},${y - 56}`, 2.6, colors.accent);
      pen.tube(`${x + 36},${y - 16} ${x + 46},${y - 24} ${x + 50},${y - 36}`, 2.6, colors.accent);
    }
  },
};

export const wiggler: Pose = {
  mood: "odd",
  mouth: "tongue",
  look: [0, 0],
  drawBehind: (pen, body) => {
    const { x, y } = body.leg;
    for (const side of [-1, 1]) {
      drawLimb(
        pen,
        `${side * x},${y - 3} ${side * (x + 5)},${y + 2} ${side * (x - 2)},${y + 7} ${side * (x + 4)},${y + 13}`,
        4.4,
      );
      drawShoe(pen, { x: side * (x + 4), y: y + 15, scale: 0.9, flip: side < 0 });
    }
  },
  drawInFront: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.arm;
    drawLimb(
      pen,
      `${-x},${y} ${-x - 6},${y + 5} ${-x - 9},${y - 3} ${-x - 16},${y + 1} ${-x - 16},${y - 9}`,
    );
    drawGlove(pen, { x: -x - 16, y: y - 10, hand: "open", turn: -10, flip: true });
    drawLimb(
      pen,
      `${x},${y} ${x + 6},${y - 5} ${x + 10},${y + 4} ${x + 17},${y} ${x + 18},${y + 10}`,
    );
    drawGlove(pen, { x: x + 18, y: y + 11, hand: "open", turn: 168, flip: true });
    if (!pen.small) {
      pen.tube(
        `${x + 9},${y - 26} ${x + 13},${y - 22} ${x + 9},${y - 17} ${x + 13},${y - 12}`,
        2.4,
        colors.accent,
      );
      pen.tube(
        `${x + 17},${y - 24} ${x + 21},${y - 20} ${x + 17},${y - 15} ${x + 21},${y - 10}`,
        2.4,
        colors.accent,
      );
      pen.tube(
        `${-x - 9},${y + 12} ${-x - 13},${y + 16} ${-x - 9},${y + 21} ${-x - 13},${y + 26}`,
        2.4,
        colors.accent,
      );
      pen.tube(
        `${-x - 17},${y + 10} ${-x - 21},${y + 14} ${-x - 17},${y + 19} ${-x - 21},${y + 24}`,
        2.4,
        colors.accent,
      );
    }
  },
};
