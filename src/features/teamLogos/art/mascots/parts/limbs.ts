import { oval, type Pen } from "../pen/Pen";

interface LimbOptions {
  x: number;
  y: number;
  turn?: number;
  scale?: number;
  /** Mirrors a right hand or foot into a left one. */
  flip?: boolean;
}

interface GloveOptions extends LimbOptions {
  hand: "open" | "point" | "fist";
}

const openHand = (pen: Pen): void => {
  const fingers = [
    { points: "-3,-7 -6.4,-13", width: 4.6 },
    { points: "0,-8 0,-15.4", width: 4.6 },
    { points: "3,-7 6.2,-13", width: 4.6 },
    { points: "4,-3 9,-5", width: 4.4 },
  ];
  pen.merge([...fingers, oval(0, -5, 5.8, 5.4)], pen.colors.cream);
  if (pen.small) return;
  pen.line("-1.8,-8.6 -2.4,-11", 1);
  pen.line("1.7,-8.6 2.4,-11", 1);
};

const pointingHand = (pen: Pen): void => {
  const fingers = [
    { points: "0,-7 0,-17", width: 4.8 },
    { points: "4,-3 7,-7", width: 4.2 },
  ];
  pen.merge([...fingers, oval(0, -5, 6, 5.4)], pen.colors.cream);
  pen.line("-4,-8 -2.4,-5.4", 1.2);
  pen.line("3.4,-9 2,-6", 1.2);
};

const fist = (pen: Pen): void => {
  pen.merge([oval(0, -5, 6.6, 6)], pen.colors.cream);
  for (const x of [-3, 0.2, 3.4]) pen.line(`${x},-10 ${x + 0.2},-6.6`, 1.3);
  pen.line("-5,-3.6 0,-2.6 4,-4.4", 1.4);
};

const HANDS = { open: openHand, point: pointingHand, fist };

/** A white cartoon glove; x, y is the wrist and the fingers point up. */
export const drawGlove = (pen: Pen, options: GloveOptions): void => {
  const { x, y, hand, turn, scale, flip = false } = options;
  pen.place({ x, y, turn, scale, stretch: flip ? -1 : 1 }, () => {
    HANDS[hand](pen);
    pen.outline("-4.6,-1.6! 4.6,-1.6! 5,2! -5,2!", pen.colors.accent);
  });
};

/** A big work boot; x, y is the top of the ankle and the toe points right. */
export const drawBoot = (pen: Pen, { x, y, turn, scale, flip = false }: LimbOptions): void => {
  const { colors } = pen;
  pen.place({ x, y, turn, scale, stretch: flip ? -1 : 1 }, () => {
    const boot = "-7,-3! 7,-3! 7.6,5 13,7.4 21,8.6 24.6,14 24,20! -8,20! -7.4,8";
    pen.outline(boot, colors.accent);
    pen.inside(boot, () => pen.fill("-9,-4! -2,-4! -2.4,10 -1,21! -10,21!", colors.accentShade));
    const sole = "-9.6,19! 25.4,19! 25.4,25! 6,25! 5,22.6! 1,22.6! 0,25! -9.6,25!";
    pen.outline(sole, colors.ink, 0.4);
    pen.outline("-9,-7! 9,-7! 9,-.6! -9,-.6!", colors.cream);
    if (pen.small) return;
    pen.line("4,4 9,2.6", 1.7, colors.cream);
    pen.line("6.6,8 11.6,5.6", 1.7, colors.cream);
  });
};

/** A sneaker; x, y is the ankle and the toe points right. */
export const drawShoe = (pen: Pen, { x, y, turn, scale, flip = false }: LimbOptions): void => {
  const { colors } = pen;
  pen.place({ x, y, turn, scale, stretch: flip ? -1 : 1 }, () => {
    pen.outline("-6,-3! 4,-3! 8,1.6 14,3.4 16.6,8! -6.6,8!", colors.accent);
    pen.outline("-7.4,7! 17.6,7! 17.4,10.6! -7.4,10.6!", colors.cream);
    if (!pen.small) pen.line("4.6,3.4 8.4,.8", 1.5, colors.cream);
  });
};

/** An arm or a leg. */
export const drawLimb = (pen: Pen, points: string, width = 4.6): void =>
  pen.tube(points, width, pen.colors.mainLight);
