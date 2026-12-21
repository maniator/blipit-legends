import { clamp } from "./vec";

/** One channel of keys: `[time, ...values]`. */
export type Keys = readonly (readonly number[])[];

export interface Track {
  times: number[];
  values: number[][];
  tangents: number[][];
}

/**
 * Shape-preserving cubic (Fritsch–Carlson). It never overshoots a key, so a channel that holds
 * a value between two keys is perfectly still: that is what keeps planted feet planted.
 */
export const buildTrack = (keys: Keys): Track => {
  const times = keys.map((k) => k[0]);
  const values = keys.map((k) => k.slice(1));
  const n = times.length;
  const width = values[0].length;
  const tangents = values.map(() => new Array<number>(width).fill(0));
  for (let c = 0; c < width; c += 1) {
    const slope = (i: number): number =>
      (values[i + 1][c] - values[i][c]) / (times[i + 1] - times[i]);
    for (let i = 1; i < n - 1; i += 1) {
      const before = slope(i - 1);
      const after = slope(i);
      if (before * after <= 0) continue;
      const h0 = times[i] - times[i - 1];
      const h1 = times[i + 1] - times[i];
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      tangents[i][c] = (w0 + w1) / (w0 / before + w1 / after);
    }
  }
  return { times, values, tangents };
};

export const sampleTrack = (track: Track, time: number): number[] => {
  const { times, values, tangents } = track;
  const last = times.length - 1;
  if (last === 0 || time <= times[0]) return values[0].slice();
  if (time >= times[last]) return values[last].slice();
  let i = 0;
  let end = last;
  while (end - i > 1) {
    const middle = (i + end) >> 1;
    if (time > times[middle]) i = middle;
    else end = middle;
  }
  const h = times[i + 1] - times[i];
  const u = clamp((time - times[i]) / h, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;
  const a = 2 * u3 - 3 * u2 + 1;
  const b = u3 - 2 * u2 + u;
  const c = -2 * u3 + 3 * u2;
  const d = u3 - u2;
  return values[i].map(
    (v, k) => a * v + b * h * tangents[i][k] + c * values[i + 1][k] + d * h * tangents[i + 1][k],
  );
};
