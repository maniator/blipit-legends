import { clamp } from "./vec";

/** One channel of keys: `[time, ...values]`. */
export type Keys = readonly (readonly number[])[];

/** Flat rows of `width` numbers, one per key: hundreds of recorded movements stay in memory. */
export interface Track {
  width: number;
  times: Float64Array;
  values: Float64Array;
  tangents: Float64Array;
}

/**
 * Shape-preserving cubic (Fritsch–Carlson). It never overshoots a key, so a channel that holds
 * a value between two keys is perfectly still: that is what keeps planted feet planted.
 */
export const buildTrack = (keys: Keys): Track => {
  const n = keys.length;
  const width = keys[0].length - 1;
  const times = Float64Array.from(keys, (k) => k[0]);
  const values = new Float64Array(n * width);
  keys.forEach((k, i) => {
    for (let c = 0; c < width; c += 1) values[i * width + c] = k[c + 1];
  });
  const tangents = new Float64Array(n * width);
  for (let c = 0; c < width; c += 1) {
    const slope = (i: number): number =>
      (values[(i + 1) * width + c] - values[i * width + c]) / (times[i + 1] - times[i]);
    for (let i = 1; i < n - 1; i += 1) {
      const before = slope(i - 1);
      const after = slope(i);
      if (before * after <= 0) continue;
      const h0 = times[i] - times[i - 1];
      const h1 = times[i + 1] - times[i];
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      tangents[i * width + c] = (w0 + w1) / (w0 / before + w1 / after);
    }
  }
  return { width, times, values, tangents };
};

export const sampleTrack = (track: Track, time: number): number[] => {
  const { width, times, values, tangents } = track;
  const row = (i: number): number[] => Array.from(values.subarray(i * width, (i + 1) * width));
  const last = times.length - 1;
  if (last === 0 || time <= times[0]) return row(0);
  if (time >= times[last]) return row(last);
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
  const from = i * width;
  const to = from + width;
  const out = new Array<number>(width);
  for (let k = 0; k < width; k += 1)
    out[k] =
      a * values[from + k] +
      b * h * tangents[from + k] +
      c * values[to + k] +
      d * h * tangents[to + k];
  return out;
};
