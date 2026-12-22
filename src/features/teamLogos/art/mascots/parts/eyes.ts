import { lightnessOf } from "../pen/color";
import type { Palette } from "../pen/palette";
import { oval, type Pen } from "../pen/Pen";

export type Mood = "mad" | "sly" | "wide" | "wink" | "odd" | "up" | "happy";

type Pair = readonly [number, number];

interface EyeStyle {
  /** Height of the eyelid at the inner and the outer corner. Without it the eye is wide open. */
  lid?: Pair;
  /** From the inner end to the outer end, for the right eye. */
  brow: readonly Pair[];
}

interface MoodStyle {
  left: EyeStyle;
  right: EyeStyle;
}

const bothEyes = (style: EyeStyle): MoodStyle => ({ left: style, right: style });

const MOODS: Record<Exclude<Mood, "happy">, MoodStyle> = {
  mad: bothEyes({
    lid: [-1.2, -7],
    brow: [
      [1.6, -4.6],
      [8, -10],
      [15, -13],
    ],
  }),
  sly: bothEyes({
    lid: [-1.6, -1.2],
    brow: [
      [1, -7],
      [8, -9],
      [14, -7],
    ],
  }),
  wide: bothEyes({
    brow: [
      [4, -14],
      [9, -17.5],
      [14, -13],
    ],
  }),
  up: bothEyes({
    brow: [
      [3, -12],
      [9, -15],
      [14, -10],
    ],
  }),
  wink: bothEyes({
    lid: [-3, -7],
    brow: [
      [2, -6],
      [8, -11],
      [15, -12],
    ],
  }),
  odd: {
    left: {
      lid: [-1, -2],
      brow: [
        [1, -5],
        [8, -8.5],
        [15, -8],
      ],
    },
    right: {
      brow: [
        [3, -13],
        [9, -17],
        [15, -12],
      ],
    },
  },
};

interface EyesOptions {
  x: number;
  y: number;
  scale?: number;
  mood?: Mood;
  /** Color of the eyelids. */
  skin?: string;
  /** How far the pupils move right and down. */
  look?: Pair;
  /** From the middle of the face to the middle of an eye. */
  gap?: number;
  iris?: string;
}

const drawHappyEyes = (pen: Pen, gap: number): void => {
  for (const side of [1, -1]) {
    pen.place({ stretch: side }, () => {
      pen.line(`${gap - 5.5},4 ${gap},-3.4 ${gap + 5.5},4`, pen.small ? 3.8 : 3.2);
      pen.brush(`${gap - 4},-9.6 ${gap + 3},-12.4 ${gap + 9},-8`, 4);
    });
  }
};

/** Two cartoon eyes with brows, around the point between them. */
export const drawEyes = (pen: Pen, options: EyesOptions): void => {
  const { colors, small } = pen;
  const { x, y, scale, mood = "mad", skin = colors.main, look = [1, 1], gap = 6.6, iris } = options;

  const drawPupil = (pupilX: number, pupilY: number): void => {
    if (iris && !small) pen.fill(oval(pupilX, pupilY, 4.6, 5.4), iris);
    pen.fill(small ? oval(pupilX, pupilY, 3.6, 4.8) : oval(pupilX, pupilY, 3.2, 4.2), colors.ink);
    if (!small) pen.fill(oval(pupilX + 1.1, pupilY - 1.7, 1.15), colors.cream);
  };

  const drawLid = (side: number, [innerY, outerY]: Pair): void => {
    const inner = side * gap - side * 8;
    const outer = side * gap + side * 8;
    pen.fill(`${inner},-14! ${outer},-14! ${outer},${outerY}! ${inner},${innerY}!`, skin);
    pen.line(`${inner},${innerY} ${outer},${outerY}`, 1.8);
  };

  pen.place({ x, y, scale }, () => {
    if (mood === "happy") {
      drawHappyEyes(pen, gap);
      return;
    }
    const eyeball = (side: number) =>
      mood === "wide" ? oval(side * gap, 0, 6.8, 9.4) : oval(side * gap, 0, 6.6, 8.2);
    for (const side of [-1, 1]) pen.inked(eyeball(side), colors.cream, small ? 1.1 : 1);
    for (const side of [-1, 1]) {
      if (mood === "wink" && side === 1) {
        pen.inked(eyeball(side), skin);
        pen.line(`${gap - 5},1 ${gap},4 ${gap + 5},0`, 3);
        pen.brush(`${gap - 5},-8 ${gap + 2},-9 ${gap + 9},-14`, 4.4);
        continue;
      }
      const { lid, brow } = side < 0 ? MOODS[mood].left : MOODS[mood].right;
      pen.inside(eyeball(side), () => {
        drawPupil(side * gap - side * 2 + look[0], look[1]);
        if (lid) drawLid(side, lid);
      });
      const browPoints = brow.map(([browX, browY]) => `${side * browX},${browY}`).join(" ");
      pen.brush(browPoints, small ? 5 : 4.6);
    }
  });
};

interface GlareOptions {
  x: number;
  y: number;
  scale?: number;
  turn?: number;
  iris?: string;
}

/** The narrow eye of an animal, for the right side; x, y is its inner corner. */
export const drawGlare = (pen: Pen, { x, y, scale, turn, iris }: GlareOptions): void => {
  const { colors } = pen;
  const irisColor = iris ?? colors.cream;
  pen.place({ x, y, scale, turn }, () => {
    pen.fill("-2.4,3.6! 1,-3.6 8,-7 18,-9.4! 15.4,-1 9,4.6 3,5.4", colors.ink);
    const eye = "1.6,2.4! 6,-1.4 14.4,-4.6! 11.6,.6 7,2.9";
    pen.fill(eye, irisColor);
    pen.inside(eye, () => {
      pen.fill(oval(7.6, -0.6, 2.5, 3), colors.ink);
      if (!pen.small && irisColor !== colors.cream) pen.fill(oval(8.4, -1.4, 0.8), colors.cream);
    });
  });
};

/** The accent color where it is light enough to glow. */
export const glowingIris = ({ accent, cream }: Palette): string =>
  lightnessOf(accent) > 0.62 ? accent : cream;
