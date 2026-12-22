import { drawBall, drawBat, drawMitt } from "../parts/gear";
import { drawGlove, drawLimb } from "../parts/limbs";
import { drawLegs } from "./legs";
import type { Pose } from "./types";

export const slugger: Pose = {
  mood: "sly",
  mouth: "smirk",
  look: [1, 0.6],
  drawBehind: (pen, body) => {
    drawLegs(pen, body);

    const { x, y } = body.arm;
    drawBat(pen, { x: x + 4, y: y + 9, length: 66, turn: 32 });
  },
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    drawLimb(pen, `${x},${y} ${x + 10},${y + 10} ${x + 5},${y + 7}`);
    drawGlove(pen, { x: x + 4, y: y + 9, hand: "fist", turn: 25, scale: 1.05 });
    drawLimb(pen, `${-x},${y} ${-x - 10},${y + 6} ${-x - 1},${y + 13}`);
    drawGlove(pen, { x: -x, y: y + 13, hand: "fist", turn: 85 });
  },
};

export const pitcher: Pose = {
  mood: "mad",
  mouth: "grin",
  look: [1, 1],
  drawBehind: (pen, body) => drawLegs(pen, body),
  drawInFront: (pen, body) => {
    const { x, y } = body.arm;
    drawLimb(pen, `${-x},${y} ${-x - 10},${y + 6} ${-x - 1},${y + 13}`);
    drawGlove(pen, { x: -x, y: y + 13, hand: "fist", turn: 85 });
    drawLimb(pen, `${x},${y} ${x + 11},${y + 2} ${x + 13},${y - 9}`);
    drawBall(pen, { x: x + 13, y: y - 22, radius: 9.6, turn: 25 });
    drawGlove(pen, { x: x + 13, y: y - 9, hand: "fist", scale: 1.1 });
  },
};

export const catcher: Pose = {
  mood: "wide",
  mouth: "open",
  look: [1, -2],
  drawBehind: (pen, body) => drawLegs(pen, body),
  drawInFront: (pen, body) => {
    const { colors } = pen;
    const { x, y } = body.arm;
    drawLimb(pen, `${-x},${y} ${-x - 10},${y + 6} ${-x - 1},${y + 13}`);
    drawGlove(pen, { x: -x, y: y + 13, hand: "fist", turn: 85 });
    drawLimb(pen, `${x},${y} ${x + 11},${y + 1} ${x + 13},${y - 9}`);
    pen.place({ x: x + 15, y: y - 18, scale: 0.4, turn: 8 }, () =>
      drawMitt(pen, { leather: colors.doughShade, shade: colors.dough }),
    );
    drawBall(pen, { x: x + 14, y: y - 20, radius: 6.4, turn: 25 });
  },
};
