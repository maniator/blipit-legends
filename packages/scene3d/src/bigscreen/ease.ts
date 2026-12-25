export const clamp = (value: number, low = 0, high = 1): number =>
  Math.min(high, Math.max(low, value));

/** 0 before `from`, 1 after `to`, straight between. */
export const ramp = (value: number, from: number, to: number): number =>
  to > from ? clamp((value - from) / (to - from)) : value >= to ? 1 : 0;

export const smooth = (amount: number): number => amount * amount * (3 - 2 * amount);

/** Arrives a little too far and settles back, the way cartoon titles pop in. */
export const pop = (amount: number): number => {
  const back = amount - 1;
  return 1 + 2.4 * back * back * back + 1.4 * back * back;
};

export const fraction = (value: number): number => value - Math.floor(value);

export const wrap = (value: number, size: number): number =>
  value - Math.floor(value / size) * size;
