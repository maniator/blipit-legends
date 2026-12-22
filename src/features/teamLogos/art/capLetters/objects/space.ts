import type { Art } from "../art";
import { circle, fill, inside, outlined, place, reach, roundTo } from "../art";
import { CREAM } from "../capColors";
import { tint } from "../colorMath";
import { jetPlane } from "../drawings/longThings";
import type { LetterObject } from "../letterObject";
import { loopAround, loopObject } from "../letterObject";

export const STAR = "M0 -20 5.6 -7.4 19.4 -6.2 9 3 12 16.4 0 9.4-12 16.4-9 3-19.4 -6.2-5.6 -7.4Z";

export const orbit = loopObject([15, 10, 70, 80], (colors) =>
  loopAround({
    radiusX: 45,
    radiusY: 14,
    width: 5,
    color: colors.object,
    turn: -18,
    y: 52,
    extras: place({ x: 30, y: 10.4 }, outlined(circle(0, 0, 7.5), CREAM)),
  }),
);

export const saturnRing = loopObject([15, 10, 70, 80], (colors) =>
  loopAround({ radiusX: 46, radiusY: 13, width: 7, color: colors.object, turn: -16, y: 50 }),
);

export const atom = loopObject([18, 12, 64, 76], (colors) => {
  const path = { radiusX: 45, radiusY: 14, width: 4, color: colors.object, y: 50 };
  const falling = loopAround({
    ...path,
    turn: 28,
    extras: outlined(circle(-32, 9.8, 5), CREAM),
  });
  const rising = loopAround({
    ...path,
    turn: -28,
    extras: outlined(circle(32, 9.8, 5), CREAM),
  });
  return {
    behind: [falling.behind, rising.behind],
    inFront: [falling.inFront, rising.inFront],
  };
});

/** A long tail toward the lower left with `head` at its tip. */
export const withComet = (head: (object: string, outline: string) => Art): LetterObject => ({
  letterBox: [10, 10, 74, 80],
  inFront: (colors) =>
    place({ x: 76, y: 25 }, [
      outlined("M-6 14C-30 32 -48 52 -68 62-58 44-36 14-12 -10Z", colors.object),
      fill("M-8 12C-22 24 -34 36 -48 46-38 32-26 14-12 0Z", CREAM),
      head(colors.object, colors.outline),
    ]),
});

export const comet = withComet((object, outline) =>
  place(
    { x: 0, y: 0, scale: 0.95, turn: 12 },
    outlined(STAR, object === CREAM ? tint(outline, 0.5) : object),
  ),
);

export const star: LetterObject = {
  letterBox: [8, 12, 80, 80],
  inFront: (colors, letter) =>
    place(
      { x: Math.min(78, letter.right - 4), y: 24, scale: 1.05, turn: 10 },
      outlined(STAR, colors.object),
    ),
};

/** A star shape with `count` even points. */
const sunburst = (count: number, outerRadius: number, innerRadius: number): string => {
  const corners = Array.from({ length: count * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = (Math.PI * index) / count;
    return `${roundTo(radius * Math.sin(angle))} ${roundTo(-radius * Math.cos(angle))}`;
  });
  return `M${corners.join("L")}Z`;
};

export const sun: LetterObject = {
  letterBox: [18, 20, 64, 68],
  behind: (colors) => place({ x: 50, y: 50 }, outlined(sunburst(14, 48, 35), colors.object)),
};

export const nova: LetterObject = {
  letterBox: [18, 18, 64, 66],
  behind: (colors) =>
    place(
      { x: 50, y: 50 },
      outlined(
        "M0 -48 9 -20 32 -34 20 -10 48 0 20 10 32 34 9 20 0 48-9 20-32 34-20 10-48 0-20 -10-32 -34-9 -20Z",
        colors.object,
      ),
    ),
};

export const laser: LetterObject = {
  letterBox: [10, 10, 80, 80],
  // The beam is cut off at the edges, so it needs the picture to stay this wide.
  behind: () => reach(-2, -2),
  inFront: (colors) => [
    inside(
      "M4 4H96V96H4Z",
      place({ x: 50, y: 50, turn: -34 }, [
        outlined("M-60 -4H60V4H-60Z", colors.object),
        fill("M-60 -1.4H60V1.4H-60Z", "#fff"),
      ]),
    ),
    place(
      { x: 80, y: 30, scale: 0.8 },
      outlined("M0 -24 5 -6 22 -10 9 0 18 14 2 7-6 22-7 5-22 6-9 -3-18 -16-4 -8Z", CREAM),
    ),
  ],
};

export const jet: LetterObject = {
  letterBox: [8, 12, 78, 80],
  inFront: (colors) => [
    outlined("M6 92C26 80 44 64 58 46L66 54C52 72 34 84 6 92Z", CREAM),
    place({ x: 69, y: 34, scale: 0.66, turn: 48 }, jetPlane(colors)),
  ],
};
