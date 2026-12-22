import { drawCap } from "../parts/cap";
import { drawEyes } from "../parts/eyes";
import { drawBall } from "../parts/gear";
import { drawLimb } from "../parts/limbs";
import { drawMouth } from "../parts/mouths";
import { mirrored, oval } from "../pen/Pen";
import type { Drawing } from "../types";

export const rocket: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ turn: pen.small ? 42 : 32, pivotX: 50, pivotY: 50 }, () => {
    pen.outline(
      "36,76! 31,90 36,96! 38,92! 43,112! 49,99! 53,118! 57,99! 62,108! 63,94! 68,95! 69,86 64,76!",
      colors.accent,
    );
    pen.fill("42,78! 41,92! 46,100! 50,92! 53,104! 57,92! 60,94! 59,78!", colors.cream);
    pen.bothSides(() => {
      const fin = "67,52! 80,60 87,74 85,92! 77,80 64,76!";
      pen.outline(fin, colors.accent);
      pen.inside(fin, () => pen.fill("66,78! 78,76 90,95! 60,95!", colors.accentShade));
    });

    const hull = mirrored("50,-8! 62,6 71,28 72,52 66,78! 50,81");
    pen.outline(hull, colors.cream);
    pen.inside(hull, () => {
      pen.fill("20,-10! 48,-10! 36,30 36,55 42,84! 20,84!", colors.creamShade);
      pen.inked(mirrored("50,-12 80,-12! 80,17! 50,21"), colors.main);
      pen.fill("20,-12! 48,-12! 41,8 39,24! 20,24!", colors.mainShade);
      pen.inked(mirrored("50,69 80,64! 80,90! 50,90"), colors.main);
    });
    drawEyes(pen, { x: 50, y: 36, scale: 1.12, skin: colors.cream, look: [1, -1] });
    drawMouth(pen, "grit", { x: 50, y: 54, scale: 1.02 });
  });
};

/** A planet with a ring and a cap. */
export const planet: Drawing = (pen, look) => {
  const { colors } = pen;
  pen.place({ x: 50, y: 52, turn: -16 }, () => {
    pen.tube("-60,-4 -44,-11 0,-15 44,-11 60,-4", 5, colors.accent);

    const globe = oval(0, 0, 38);
    pen.outline(globe, colors.main);
    pen.inside(globe, () => {
      pen.fill("-40,-40! -14,-40! -26,-8 -14,26 12,40! -40,40!", colors.mainShade);
      pen.line("-40,-19 0,-14 40,-19", 4, colors.mainLight);
    });

    const ring =
      "-36,-1! -20,12 0,15 20,12 36,-1! 50,-7! 66,-3 58,10 38,18 0,23 -38,18 -58,10 -66,-3 -50,-7!";
    pen.outline(ring, colors.accent);
    pen.inside(ring, () =>
      pen.fill("-66,8! -30,17 0,19.6 30,17 66,8! 66,36! -66,36!", colors.accentShade),
    );
  });
  drawEyes(pen, { x: 51, y: 43, scale: 1.1, mood: "sly" });
  pen.brush("44,82 52,84 60,79", 3.4);
  drawCap(pen, {
    x: 48,
    y: 24,
    scale: 0.96,
    turn: -12,
    crown: colors.accent === colors.cream ? colors.mainShade : colors.accent,
    brim: colors.cream,
    letter: look.letter,
  });
};

export const comet: Drawing = (pen) => {
  const { colors } = pen;
  pen.outline("58,28! 96,-14! 84,8! 116,-10! 98,18! 126,14! 100,34! 118,40! 72,74!", colors.accent);
  pen.outline("50,24! 88,2! 78,22! 106,12! 90,30! 106,34! 72,66!", colors.accentLight);

  const rock = oval(38, 62, 34);
  pen.outline(rock, colors.main);
  pen.inside(rock, () => {
    pen.fill("-4,20! 20,20! 10,56 22,84 50,100! -4,100!", colors.mainShade);
    for (const [x, y, radius] of [
      [60, 46, 5],
      [62, 78, 4],
      [14, 82, 4],
    ]) {
      pen.fill(oval(x, y, radius), colors.mainShade);
    }
  });
  drawEyes(pen, { x: 36, y: 56, scale: 1.2, look: [-1, 1] });
  drawMouth(pen, "grin", { x: 36, y: 73, scale: 1.15 });
};

export const nova: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ x: 50, y: 50 }, () => {
    for (let ray = 0; ray < 8; ray++) {
      pen.place({ turn: ray * 45 }, () =>
        pen.outline(
          `-15,-26! 0,${ray % 2 ? -48 : -64}! 15,-26!`,
          ray % 2 ? colors.accent : colors.main,
        ),
      );
    }
    pen.outline(oval(0, 0, 33), colors.main);
    pen.fill("-26,-18 -14,-28 -20,-4 -10,18 6,30 -14,28 -29,8", colors.mainShade);
  });
  drawEyes(pen, { x: 50, y: 45, scale: 1.25, mood: "wide", look: [0, 0] });
  drawMouth(pen, "grin", { x: 50, y: 63, scale: 1.2 });
};

export const star: Drawing = (pen) => {
  const { colors } = pen;
  const starShape = "50,-6! 65,30! 104,33! 74,58! 84,96! 50,76! 16,96! 26,58! -4,33! 35,30!";
  pen.outline(starShape, colors.main);
  pen.inside(starShape, () =>
    pen.fill(
      "50,-10! 50,6! 40,36! 8,38! 34,60! 24,90! 50,72! 50,84! 0,110! -10,20!",
      colors.mainShade,
    ),
  );
  drawEyes(pen, { x: 50, y: 40, scale: 1.1 });
  drawMouth(pen, "grin", { x: 50, y: 57 });
  if (!pen.small) {
    drawLimb(pen, "92,40 108,44 112,30");
    drawBall(pen, { x: 112, y: 16, radius: 10 });
  }
};

export const sun: Drawing = (pen) => {
  const { colors } = pen;
  pen.place({ x: 50, y: 50 }, () => {
    for (let ray = 0; ray < 12; ray++) {
      pen.place({ turn: ray * 30 }, () =>
        pen.outline("-9,-34! 0,-55! 9,-34!", ray % 2 ? colors.accent : colors.main),
      );
    }
    pen.outline(oval(0, 0, 37), colors.main);
    pen.fill("-30,-20 -16,-32 -24,-6 -12,20 8,34 -16,32 -33,8", colors.mainShade);
  });

  pen.inked("22,36! 48,36! 47,50 40,56 30,55 23,48!", colors.ink);
  pen.inked("52,36! 78,36! 77,48 70,55 60,56 53,50!", colors.ink);
  pen.line("20,37 80,37", 3.4);
  pen.fill("28,39! 34,39! 28,49!", colors.cream);
  pen.fill("58,39! 64,39! 58,49!", colors.cream);
  drawMouth(pen, "grin", { x: 50, y: 64, scale: 1.4 });
};
