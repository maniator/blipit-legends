import type { Art, Stretch } from "./art";
import { inside, outlined } from "./art";
import type { CapColors } from "./capColors";
import { CREAM } from "./capColors";
import { GLYPHS } from "./glyphs";

export type Box = readonly [left: number, top: number, width: number, height: number];

/** A letter fitted into a box, with the places other drawings hold on to. */
export interface LetterFrame {
  path: string;
  stretch: Stretch;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  /** Right edge of the letter in font units. */
  glyphRight: number;
  /** Middle and width of the flat top. */
  ledge: { center: number; width: number };
  hole?: { x: number; y: number };
  gap: { x: number; y: number };
  /** From font units to the picture. */
  toX: (fontX: number) => number;
  toY: (fontY: number) => number;
}

export const frameLetter = (character: string, box: Box): LetterFrame => {
  const [boxLeft, boxTop, boxWidth, boxHeight] = box;
  const glyph = GLYPHS[character];
  const [glyphLeft, glyphTop, glyphRight, glyphBottom] = glyph.box;
  const glyphWidth = glyphRight - glyphLeft;

  // Letters fill the box, but never get much wider or narrower than the font drew them.
  const scaleY = boxHeight / (glyphBottom - glyphTop);
  const fitX = boxWidth / glyphWidth;
  const widest = Math.min(fitX, scaleY * 1.22);
  const scaleX = Math.max(widest, Math.min(scaleY * 0.8, fitX));

  const width = glyphWidth * scaleX;
  const x = boxLeft + (boxWidth - width) / 2 - glyphLeft * scaleX;
  const y = boxTop - glyphTop * scaleY;
  const toX = (fontX: number): number => x + fontX * scaleX;
  const toY = (fontY: number): number => y + fontY * scaleY;
  const [ledgeLeft, ledgeRight] = glyph.ledge.map(toX);

  return {
    path: glyph.path,
    stretch: { x, y, scaleX, scaleY },
    left: toX(glyphLeft),
    right: toX(glyphRight),
    top: toY(glyphTop),
    bottom: toY(glyphBottom),
    width,
    glyphRight,
    ledge: { center: (ledgeLeft + ledgeRight) / 2, width: ledgeRight - ledgeLeft },
    hole: glyph.hole && { x: toX(glyph.hole[0]), y: toY(glyph.hole[1]) },
    gap: { x: toX(glyph.gap[0]), y: toY(glyph.gap[1]) },
    toX,
    toY,
  };
};

interface LetterStyle {
  color?: string;
  /** Drawn on the letter in font units, and cut off at its outline. */
  marks?: Art;
}

export const drawLetter = (
  colors: CapColors,
  frame: LetterFrame,
  { color = colors.letter, marks }: LetterStyle = {},
): Art => {
  const letter = outlined(frame.path, color, colors.darkLetter ? CREAM : undefined);
  return {
    kind: "stretched",
    stretch: frame.stretch,
    art: marks ? [letter, inside(frame.path, marks)] : letter,
  };
};
