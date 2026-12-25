import { circle, fill, line, outlined, outlinedLine, place } from "../art";
import { CREAM } from "../capColors";
import { loopAround, loopObject } from "../letterObject";
import { STAR } from "./space";

export const twister = loopObject([17, 7, 66, 88], (colors) => {
  const loops = [
    { radiusX: 44, radiusY: 9, y: 24 },
    { radiusX: 36, radiusY: 8, y: 46 },
    { radiusX: 27, radiusY: 7, y: 66 },
  ].map((size) => loopAround({ ...size, width: 7, color: colors.object, turn: -7 }));
  return { behind: loops.map((loop) => loop.behind), inFront: loops.map((loop) => loop.inFront) };
});

export const ribbon = loopObject([16, 10, 68, 80], (colors) => {
  const loops = [
    { radiusX: 44, y: 34 },
    { radiusX: 40, y: 62 },
  ].map((size) => loopAround({ ...size, radiusY: 10, width: 6, color: colors.object, turn: -14 }));
  return {
    behind: loops.map((loop) => loop.behind),
    inFront: [
      loops.map((loop) => loop.inFront),
      place({ x: 88, y: 20, scale: 0.55 }, outlined(STAR, CREAM)),
    ],
  };
});

export const worm = loopObject([15, 12, 70, 80], (colors) => {
  const body = loopAround({
    radiusX: 39,
    radiusY: 12,
    width: 10,
    color: colors.object,
    turn: -14,
    y: 62,
  });
  return {
    behind: [outlinedLine("M80 60C98 46 92 20 76 22", 10, colors.object), body.behind],
    inFront: [
      body.inFront,
      place({ x: 74, y: 20 }, [
        outlined(circle(0, 0, 9.4), colors.object),
        fill(circle(-4, -1, 2) + circle(3, -1, 2), colors.outline),
        line("M-3 4C-1 6 1 6 3 4", 1.6, colors.outline),
      ]),
    ],
  };
});
