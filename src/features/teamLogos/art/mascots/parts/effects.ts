import { oval, type Pen, shape } from "../pen/Pen";

interface EffectOptions {
  x: number;
  y: number;
  scale?: number;
  turn?: number;
}

export const drawLightningBolt = (pen: Pen, placement: EffectOptions): void =>
  pen.place(placement, () =>
    pen.outline("4,-20! -10,3! -1,3! -6,22! 12,-4! 2,-4! 12,-20!", pen.colors.accent),
  );

/** A puff of dust behind a runner. */
export const drawDust = (pen: Pen, placement: EffectOptions): void => {
  if (pen.small) return;
  pen.place(placement, () =>
    pen.merge(
      [oval(0, 0, 7), oval(-10, 2, 6), oval(-19, 4, 4.4), oval(-5, 5, 6)],
      pen.colors.cream,
    ),
  );
};

export const drawNote = (pen: Pen, placement: EffectOptions): void =>
  pen.place(placement, () =>
    pen.merge(
      [
        { points: "0,0 0,-15", width: 2.6 },
        shape("-1.3,-17! 5,-14 8.4,-8 6,-3! 5.4,-8 -1.3,-10!"),
        oval(-3, 0, 4.6, 3.6),
      ],
      pen.colors.accent,
    ),
  );

export const drawDoubleNote = (pen: Pen, placement: EffectOptions): void =>
  pen.place(placement, () =>
    pen.merge(
      [
        { points: "0,0 0,-15", width: 2.6 },
        { points: "11,-2 11,-17", width: 2.6 },
        shape("-1.3,-17! 12.3,-19! 12.3,-13.6! -1.3,-11.6!"),
        oval(-3, 0, 4.4, 3.5),
        oval(8, -2, 4.4, 3.5),
      ],
      pen.colors.accent,
    ),
  );
