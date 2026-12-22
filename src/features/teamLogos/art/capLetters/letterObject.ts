import type { Art, Drawing, Spot } from "./art";
import { fill, inside, outlinedLine, place } from "./art";
import type { CapColors } from "./capColors";
import { CREAM } from "./capColors";
import { paw, wing } from "./drawings/faceParts";
import type { Box, drawLetter, LetterFrame } from "./letterFrame";

type LetterDrawing = (colors: CapColors, letter: LetterFrame) => Art;

/** A thing and how it is built together with the letter. */
export interface LetterObject {
  letterBox: Box;
  behind?: LetterDrawing;
  inFront?: LetterDrawing;
  /** It sits on top of the letter, so nothing else fits there. */
  standsOnTop?: boolean;
  /** It takes the place of the left stem. Letters without one use this object instead. */
  withoutStem?: LetterObject;
  /** Someone took bites out of the letter. */
  bitten?: boolean;
  letterStyle?: (colors: CapColors, letter: LetterFrame) => Parameters<typeof drawLetter>[2];
}

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** The hole of the letter if it has one, otherwise its roomiest gap. */
export const pocketOf = ({ hole, gap }: LetterFrame): { x: number; y: number } =>
  hole ?? { x: clamp(gap.x, 20, 80), y: clamp(gap.y, 20, 82) };

interface HeadOptions {
  scale?: number;
  tail?: "fluffy" | "thin";
  /** For heads that end in a neck or tentacles. */
  noPaws?: boolean;
}

const pawsOnLedge = (colors: CapColors, letter: LetterFrame): Art => {
  const { center, width } = letter.ledge;
  const x = clamp(width / 2 - 3, 14, 26);
  const right = place({ x, y: 0 }, paw(colors));
  const left = place({ x: 0, y: 0, mirrored: true }, right);
  return [right, left].map((art) => place({ x: center, y: letter.top + 3 }, art));
};

const TAIL = "M-6 0C10 4 14 -8 9 -18 6 -26 10 -32 14 -32";
const TAIL_TIP = "M8.6 -21C7 -28 10 -32 14 -32";

const tailBehind =
  (tail: "fluffy" | "thin"): LetterDrawing =>
  (colors, letter) => {
    const fluffy = tail === "fluffy";
    const width = fluffy ? 10 : 6.5;
    return place({ x: letter.right - 4, y: letter.bottom - 6 }, [
      outlinedLine(TAIL, width, colors.object),
      outlinedLine(TAIL_TIP, width, fluffy ? CREAM : colors.onCap),
    ]);
  };

/** An animal looks over the letter and holds on to it. */
export const headOnTop = (
  head: Drawing,
  { scale = 1, tail, noPaws = false }: HeadOptions = {},
): LetterObject => ({
  letterBox: [10, 43, 80, 54],
  standsOnTop: true,
  behind: tail && tailBehind(tail),
  inFront: (colors, letter) => [
    noPaws ? [] : pawsOnLedge(colors, letter),
    place({ x: letter.ledge.center, y: letter.top - 1, scale: scale * 0.98 }, head(colors)),
  ],
});

export const wingedHeadOnTop = (head: Drawing): LetterObject => ({
  ...headOnTop(head, { noPaws: true }),
  letterBox: [20, 43, 60, 54],
  behind: (colors, letter) => {
    const y = letter.top + 26;
    return [
      place({ x: letter.right - 8, y, scale: 0.95 }, wing(colors)),
      place({ x: letter.left + 8, y, scale: 0.95, mirrored: true }, wing(colors)),
    ];
  },
});

interface HatOptions {
  scale?: number;
  turn?: number;
  shiftX?: number;
}

export const HAT_TURN = -6;

export const hatOnTop = (
  hat: Drawing,
  { scale = 1, turn = HAT_TURN, shiftX = 0 }: HatOptions = {},
): LetterObject => ({
  letterBox: [9, 38, 82, 58],
  standsOnTop: true,
  inFront: (colors, letter) =>
    place(
      {
        x: clamp(letter.ledge.center + shiftX, 26, 74),
        y: letter.top + 1,
        scale: scale * 1.06,
        turn,
      },
      hat(colors),
    ),
});

interface ThroughOptions {
  turn?: number;
  scale?: number;
  pointsDown?: boolean;
}

/** A long thing stuck through the letter: its lower end is behind, its upper end comes out in front. */
export const throughLetter = (
  longThing: Drawing,
  { turn = 36, scale = 1.1, pointsDown = false }: ThroughOptions = {},
): LetterObject => {
  const spot: Spot = { x: 50, y: 50, scale, turn };
  const direction: Spot = { x: 0, y: 0, turn: pointsDown ? 180 : 0 };
  return {
    letterBox: [12, 12, 76, 76],
    behind: (colors) => place(spot, place(direction, longThing(colors))),
    inFront: (colors) =>
      place(spot, [
        place({ x: 0, y: 4 }, fill("M-14 0C-8 -6 8 -6 14 0 8 6 -8 6 -14 0Z", colors.outline)),
        inside("M-60 -90H60V4H-60Z", place(direction, longThing(colors))),
      ]),
  };
};

interface StemOptions {
  /** Middle of the thing, in font units. */
  fontX?: number;
  /** For letters without a stem, where it goes through the letter. */
  turn?: number;
}

export const asLeftStem = (
  longThing: Drawing,
  { fontX = 21, turn }: StemOptions = {},
): LetterObject => ({
  letterBox: [12, 8, 80, 84],
  withoutStem: throughLetter(longThing, { turn }),
  inFront: (colors, letter) =>
    place({ x: letter.toX(fontX) - 1, y: 50, scale: 0.9 }, longThing(colors)),
});

export interface Loop {
  behind: Art;
  inFront: Art;
}

interface LoopOptions {
  radiusX: number;
  radiusY: number;
  width: number;
  color: string;
  turn: number;
  y: number;
  /** Drawn in front, turned with the loop. */
  extras?: Art;
}

export const ellipse = (radiusX: number, radiusY: number): string =>
  `M${-radiusX} 0A${radiusX} ${radiusY} 0 1 1 ${radiusX} 0A${radiusX} ${radiusY} 0 1 1 ${-radiusX} 0Z`;

/** Keeps the near half of a loop around x = 0, y = 0. */
export const NEAR_HALF = "M-70 0H70V60H-70Z";

/** A ring that passes behind the letter and comes back in front. */
export const loopAround = ({
  radiusX,
  radiusY,
  width,
  color,
  turn,
  y,
  extras = [],
}: LoopOptions): Loop => {
  const ring = outlinedLine(ellipse(radiusX, radiusY), width, color);
  const spot: Spot = { x: 50, y, turn };
  return {
    behind: place(spot, ring),
    inFront: place(spot, [inside(NEAR_HALF, ring), extras]),
  };
};

export const loopObject = (letterBox: Box, loop: (colors: CapColors) => Loop): LetterObject => ({
  letterBox,
  behind: (colors) => loop(colors).behind,
  inFront: (colors) => loop(colors).inFront,
});
