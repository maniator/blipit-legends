/**
 * Athletic block lettering, drawn as thick strokes with cut corners like the tackle twill on real
 * jerseys. No font file is needed. Points sit on a grid 2 wide and 4 high; a third value of 1 cuts
 * that corner.
 */
type Point = readonly [x: number, y: number, cut?: 1];
type Stroke = readonly Point[];

const ring = (left: number, top: number, right: number, bottom: number): Stroke => [
  [(left + right) / 2, top],
  [right, top, 1],
  [right, bottom, 1],
  [left, bottom, 1],
  [left, top, 1],
  [(left + right) / 2, top],
];

const GLYPHS: Record<string, readonly Stroke[]> = {
  "0": [ring(0, 0, 2, 4)],
  "1": [
    [
      [0.3, 0.75],
      [1.05, 0],
      [1.05, 4],
    ],
    [
      [0.2, 4],
      [1.9, 4],
    ],
  ],
  "2": [
    [
      [0, 0.7],
      [0, 0, 1],
      [2, 0, 1],
      [2, 1.9, 1],
      [0, 2.9, 1],
      [0, 4],
      [2, 4],
    ],
  ],
  "3": [
    [
      [0, 0.6],
      [0, 0, 1],
      [2, 0, 1],
      [2, 1.9, 1],
      [0.8, 1.9],
    ],
    [
      [0.8, 1.9],
      [2, 1.9, 1],
      [2, 4, 1],
      [0, 4, 1],
      [0, 3.4],
    ],
  ],
  "4": [
    [
      [1.75, 4],
      [1.75, 0],
      [1.45, 0],
      [-0.25, 2.75],
      [2.35, 2.75],
    ],
  ],
  "5": [
    [
      [1.9, 0],
      [0, 0],
      [0, 1.65],
      [2, 1.65, 1],
      [2, 4, 1],
      [0, 4, 1],
      [0, 3.45],
    ],
  ],
  "6": [
    [
      [2, 0.55],
      [2, 0, 1],
      [0, 0, 1],
      [0, 4, 1],
      [2, 4, 1],
      [2, 1.75, 1],
      [0, 1.75],
    ],
  ],
  "7": [
    [
      [0, 0.7],
      [0, 0],
      [2, 0],
      [2, 0.8],
      [0.75, 4],
    ],
  ],
  "8": [ring(0.08, 0, 1.92, 1.85), ring(0, 1.85, 2, 4)],
  "9": [
    [
      [0, 3.45],
      [0, 4, 1],
      [2, 4, 1],
      [2, 0, 1],
      [0, 0, 1],
      [0, 2.25, 1],
      [2, 2.25],
    ],
  ],
  A: [
    [
      [0, 4],
      [0, 1],
      [0.6, 0],
      [1.4, 0],
      [2, 1],
      [2, 4],
    ],
    [
      [0, 2.5],
      [2, 2.5],
    ],
  ],
  B: [
    [
      [0, 1.9],
      [0, 0],
      [1.9, 0, 1],
      [1.9, 1.9, 1],
      [0, 1.9],
    ],
    [
      [0, 1.9],
      [2, 1.9, 1],
      [2, 4, 1],
      [0, 4],
      [0, 1.9],
    ],
  ],
  C: [
    [
      [2, 0.8],
      [2, 0, 1],
      [0, 0, 1],
      [0, 4, 1],
      [2, 4, 1],
      [2, 3.2],
    ],
  ],
  D: [
    [
      [0, 2],
      [0, 0],
      [2, 0, 1],
      [2, 4, 1],
      [0, 4],
      [0, 2],
    ],
  ],
  E: [
    [
      [2, 0],
      [0, 0],
      [0, 4],
      [2, 4],
    ],
    [
      [0, 1.95],
      [1.5, 1.95],
    ],
  ],
  F: [
    [
      [2, 0],
      [0, 0],
      [0, 4],
    ],
    [
      [0, 1.95],
      [1.5, 1.95],
    ],
  ],
  G: [
    [
      [2, 0.7],
      [2, 0, 1],
      [0, 0, 1],
      [0, 4, 1],
      [2, 4, 1],
      [2, 2.2],
      [1.1, 2.2],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 4],
    ],
    [
      [2, 0],
      [2, 4],
    ],
    [
      [0, 2],
      [2, 2],
    ],
  ],
  I: [
    [
      [0.3, 0],
      [0.3, 4],
    ],
  ],
  J: [
    [
      [2, 0],
      [2, 4, 1],
      [0, 4, 1],
      [0, 2.8],
    ],
  ],
  K: [
    [
      [0, 0],
      [0, 4],
    ],
    [
      [2, 0],
      [0.5, 1.8],
    ],
    [
      [0.8, 1.6],
      [2.05, 4],
    ],
  ],
  L: [
    [
      [0, 0],
      [0, 4],
      [2, 4],
    ],
  ],
  M: [
    [
      [0, 4],
      [0, 0],
      [1.2, 2.6],
      [2.4, 0],
      [2.4, 4],
    ],
  ],
  N: [
    [
      [0, 4],
      [0, 0],
      [2, 4],
      [2, 0],
    ],
  ],
  O: [ring(0, 0, 2, 4)],
  P: [
    [
      [0, 4],
      [0, 0],
      [2, 0, 1],
      [2, 2.3, 1],
      [0, 2.3],
    ],
  ],
  Q: [
    ring(0, 0, 2, 4),
    [
      [1.2, 2.8],
      [2.2, 4.3],
    ],
  ],
  R: [
    [
      [0, 4],
      [0, 0],
      [2, 0, 1],
      [2, 2.1, 1],
      [0, 2.1],
    ],
    [
      [1.1, 2.1],
      [2.05, 4],
    ],
  ],
  S: [
    [
      [2, 0.6],
      [2, 0, 1],
      [0, 0, 1],
      [0, 1.95, 1],
      [2, 1.95, 1],
      [2, 4, 1],
      [0, 4, 1],
      [0, 3.4],
    ],
  ],
  T: [
    [
      [0, 0],
      [2, 0],
    ],
    [
      [1, 0],
      [1, 4],
    ],
  ],
  U: [
    [
      [0, 0],
      [0, 4, 1],
      [2, 4, 1],
      [2, 0],
    ],
  ],
  V: [
    [
      [0, 0],
      [1, 4],
      [2, 0],
    ],
  ],
  W: [
    [
      [0, 0],
      [0.55, 4],
      [1.4, 1],
      [2.25, 4],
      [2.8, 0],
    ],
  ],
  X: [
    [
      [0, 0],
      [2, 4],
    ],
    [
      [2, 0],
      [0, 4],
    ],
  ],
  Y: [
    [
      [0, 0],
      [1, 2.1],
      [2, 0],
    ],
    [
      [1, 2.1],
      [1, 4],
    ],
  ],
  Z: [
    [
      [0, 0],
      [2, 0],
      [0, 4],
      [2, 4],
    ],
  ],
  "-": [
    [
      [0.3, 2.2],
      [1.6, 2.2],
    ],
  ],
  ".": [
    [
      [0.4, 3.85],
      [0.6, 3.85],
    ],
  ],
  "'": [
    [
      [0.5, 0],
      [0.5, 1],
    ],
  ],
  " ": [],
};

const CUT = 0.62;
const LIGATURES: Record<string, string> = {
  Ø: "O",
  Ł: "L",
  Đ: "D",
  Ð: "D",
  Æ: "AE",
  Œ: "OE",
  Þ: "TH",
};
/** Accents and ligatures that have no block form of their own become plain letters. */
const plain = (text: string) =>
  text
    .toUpperCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/[ØŁĐÐÆŒÞ]/g, (c) => LIGATURES[c]);

export const canDraw = (text: string): boolean => [...plain(text)].every((c) => c in GLYPHS);

const widthOf = (c: string) =>
  c === " " ? 1.1 : Math.max(0.6, ...GLYPHS[c].flatMap((s) => s.map(([x]) => x)));

/** Slanted strokes run on past the top and bottom of the letter, which are then cut level. */
const runOn = (end: Point, before: Point): Point => {
  const [x, y] = end;
  const [dx, dy] = [x - before[0], y - before[1]];
  if (!dx || !dy || (y > 0.01 && y < 3.99)) return end;
  return [x + dx * (0.7 / Math.abs(dy)), y + 0.7 * Math.sign(dy)];
};

const trace = (g: CanvasRenderingContext2D, line: Stroke) => {
  const last = line.length - 1;
  const stroke = line.map((p, i) =>
    i === 0 ? runOn(p, line[1]) : i === last ? runOn(p, line[last - 1]) : p,
  );
  g.beginPath();
  stroke.forEach(([x, y, cut], i) => {
    if (!cut || i === 0 || i === stroke.length - 1) {
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
      return;
    }
    const toward = ([a, b]: Point): [number, number] => {
      const d = Math.hypot(a - x, b - y);
      const t = Math.min(CUT, d / 2) / d;
      return [x + (a - x) * t, y + (b - y) * t];
    };
    g.lineTo(...toward(stroke[i - 1]));
    g.lineTo(...toward(stroke[i + 1]));
  });
  g.stroke();
};

export interface BlockText {
  text: string;
  /** Middle of the text, and its height, in pixels. */
  x: number;
  y: number;
  height: number;
  maxWidth: number;
  /** How far the ends sit below the middle. */
  arch?: number;
  /** Thickness of a stroke, as a share of the height. */
  weight?: number;
  /** From the lowest layer of cloth to the top one; `grow` widens a layer, as a share of the height. */
  layers: readonly { color: string; grow: number }[];
}

/** Lays the cloth layers of each letter on top of each other. */
export const drawBlock = (g: CanvasRenderingContext2D, options: BlockText): void => {
  const { x, y, height, maxWidth, arch = 0, weight = 0.2, layers } = options;
  const letters = [...plain(options.text)];
  // The strokes reach past the grid by half their thickness.
  const unit = (height * (1 - weight)) / 4;
  const thick = (height * weight) / unit;
  const outer = Math.max(...layers.map((l) => l.grow)) * (height / unit);
  const gap = thick + outer * 1.6 + 0.32;
  const widths = letters.map(widthOf);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (letters.length - 1) + thick;
  const squeeze = Math.min(1, maxWidth / (total * unit));
  const half = (total * unit * squeeze) / 2;
  const place = (each: (c: string) => void) => {
    let cursor = thick / 2 - total / 2;
    letters.forEach((c, i) => {
      const middle = (cursor + widths[i] / 2) * unit * squeeze;
      const t = half > 0 ? middle / half : 0;
      g.save();
      g.translate(x + middle, y + arch * t * t);
      g.rotate(Math.atan2(2 * arch * t, half));
      g.scale(unit * squeeze, unit);
      g.translate(-widths[i] / 2, -2);
      each(c);
      g.restore();
      cursor += widths[i] + gap;
    });
  };
  g.save();
  g.lineJoin = "miter";
  g.miterLimit = 10;
  g.lineCap = "square";
  for (const { color, grow } of layers) {
    g.strokeStyle = color;
    g.lineWidth = thick + (grow * 2 * height) / unit;
    const reach = g.lineWidth / 2;
    place((c) => {
      g.beginPath();
      g.rect(-9, -reach, 20, 4 + 2 * reach);
      g.clip();
      GLYPHS[c].forEach((stroke) => trace(g, stroke));
    });
  }
  g.restore();
};
