import { mirrored, oval, type Pen } from "../pen/Pen";

export type MouthKind =
  | "grin"
  | "open"
  | "grit"
  | "smirk"
  | "fang"
  | "whistle"
  | "tongue"
  | "nibble";

interface MouthOptions {
  x: number;
  y: number;
  scale?: number;
}

const grin = (pen: Pen): void => {
  const { colors } = pen;
  const mouth = mirrored("0,-1 11,-5! 9.4,4 5,8.4 0,9.6", 0);
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(0, 10, 7, 4.6), colors.tongue);
    pen.fill(mirrored("0,-6 14,-8! 12,-.6 0,3.4", 0), colors.cream);
  });
  for (const side of [1, -1]) {
    pen.line(`${side * 9.6},-7 ${side * 12.6},-5.6 ${side * 13},-3`, 1.8);
  }
};

const open = (pen: Pen): void => {
  const { colors } = pen;
  const mouth = mirrored("0,-3 9,-5! 8.6,5 0,11", 0);
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(0, 11, 7, 5), colors.tongue);
    pen.fill(mirrored("0,-6 12,-8! 11,-1 0,.6", 0), colors.cream);
  });
};

const grit = (pen: Pen): void => {
  const teeth = mirrored("0,-4 9,-5.4 12.6,-3 11.6,4 8,6.4 0,6", 0);
  pen.inked(teeth, pen.colors.cream, 1.1);
  pen.inside(teeth, () => {
    pen.line("-13,.6 0,1.4 13,.6", 1.5);
    for (const x of pen.small ? [-4, 4] : [-8, -3.8, 0, 3.8, 8]) {
      pen.line(`${x},-7 ${x * 0.96},8`, 1.4);
    }
  });
  for (const side of [1, -1]) {
    pen.line(`${side * 13},-6.6 ${side * 15},-3 ${side * 14},1`, 1.8);
  }
};

const smirk = (pen: Pen): void => {
  pen.brush("-9,1 0,5 11,-4", 3.4);
  pen.line("9.6,-7 12.6,-4.4 12.8,-1.4", 1.9);
};

const fang = (pen: Pen): void => {
  const { colors } = pen;
  const mouth = mirrored("0,-1 11,-5! 10,3 6,8 0,9", 0);
  pen.inked(mouth, colors.ink);
  pen.inside(mouth, () => {
    pen.fill(oval(0, 10, 6, 4), colors.tongue);
    pen.fill("-11,-6! 11,-6! 9,-1! 7,4! 4,.6! 0,1.8! -4,.6! -7,4! -9,-1!", colors.cream);
  });
};

const whistle = (pen: Pen): void => {
  pen.inked(oval(0, 2, 5.4, 5.8), pen.colors.accent);
  pen.fill(oval(0, 2.2, 2.5, 3), pen.colors.ink);
  for (const side of [1, -1]) {
    pen.line(`${side * 8},-2 ${side * 9.6},2 ${side * 8},6`, 1.8);
  }
};

const tongue = (pen: Pen): void => {
  pen.line("-10,-3 -4,1.4 3,1.6 10,-4", 2.6);
  pen.line("8,-6 11,-4.6 12,-2", 1.8);
  pen.inked("0,2! 8,-.6! 10.6,6 8,11.4 3.6,10.6 1,7", pen.colors.tongue, 0.9);
  if (!pen.small) pen.line("5,3 6.4,7", 1.2);
};

const nibble = (pen: Pen): void => {
  const { colors } = pen;
  pen.inked(mirrored("0,-4 13,-6.6! 10.4,1 5,4 0,4.6", 0), colors.ink);
  pen.inked("-7.4,-3.6! 0,-3! 0,9! -6.8,8.4!", colors.cream);
  pen.inked("7.4,-3.6! 0,-3! 0,9! 6.8,8.4!", colors.cream);
  for (const side of [1, -1]) {
    pen.line(`${side * 12},-9 ${side * 15},-7 ${side * 15.4},-4`, 1.8);
  }
};

const MOUTHS: Record<MouthKind, (pen: Pen) => void> = {
  grin,
  open,
  grit,
  smirk,
  fang,
  whistle,
  tongue,
  nibble,
};

export const drawMouth = (pen: Pen, kind: MouthKind, { x, y, scale }: MouthOptions): void =>
  pen.place({ x, y, scale }, () => MOUTHS[kind](pen));

const drawTeethInHole = (pen: Pen, kind: MouthKind): void => {
  const { colors, small } = pen;
  if (kind === "grit") {
    pen.fill("-12,-8! 12,-8! 12,10! -12,10!", colors.cream);
    pen.line("-12,1 0,1.8 12,1", 1.7);
    for (const x of small ? [-3.4, 3.4] : [-5.6, -1.9, 1.9, 5.6]) {
      pen.line(`${x},-8 ${x},10`, 1.5);
    }
  } else if (kind === "nibble") {
    pen.fill("-5.6,-8! 5.6,-8! 5.4,2.6! -5.4,2.6!", colors.cream);
    pen.line("0,-8 0,2.6", 1.3);
    pen.fill(oval(0, 9, 6, 3.6), colors.tongue);
  } else if (kind !== "whistle") {
    pen.fill(mirrored("0,-9 12,-9! 12,-2.6 0,-1.6", 0), colors.cream);
    pen.fill(oval(1, 8.6, 6.4, 4.4), colors.tongue);
  }
};

/** For round food with a hole, where the hole is the mouth. */
export const drawHoleMouth = (pen: Pen, kind: MouthKind, { x, y, scale }: MouthOptions): void =>
  pen.place({ x, y, scale }, () => {
    const { colors } = pen;
    const hole = oval(0, 0.9, 9.4, 7.2);
    pen.inked(oval(0, 0, 12, 9.6), colors.dough);
    pen.inked(hole, colors.ink);
    pen.inside(hole, () => drawTeethInHole(pen, kind));
    if (kind === "tongue") pen.inked("0,3! 7,2! 9,9 6,14 1.6,12", colors.tongue);
  });
