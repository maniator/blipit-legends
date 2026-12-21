/** Small pure building blocks for the synthesized field sounds. */

export interface Mode {
  hz: number;
  /** Seconds to fall by 60 dB. */
  decay: number;
  level: number;
}

export const silence = (seconds: number, rate: number): Float32Array =>
  new Float32Array(Math.ceil(seconds * rate));

/** Struck-object resonances. */
export const addModes = (
  out: Float32Array,
  rate: number,
  options: { at: number; modes: readonly Mode[]; gain: number },
): void => {
  const { at, modes, gain } = options;
  const start = Math.floor(at * rate);
  for (const { hz, decay, level } of modes) {
    const step = (2 * Math.PI * hz) / rate;
    const fall = Math.exp(-6.9 / (decay * rate));
    let amplitude = level * gain;
    const end = Math.min(out.length, start + Math.ceil(decay * rate * 1.2));
    for (let i = start; i < end; i++) {
      out[i] += Math.sin((i - start) * step) * amplitude;
      amplitude *= fall;
    }
  }
};

export interface NoiseBurst {
  at: number;
  attack: number;
  decay: number;
  low: number;
  high: number;
  gain: number;
}

/** Noise between two corner frequencies with a percussive envelope. */
export const addNoise = (
  out: Float32Array,
  rate: number,
  noise: () => number,
  burst: NoiseBurst,
): void => {
  const { at, attack, decay, low, high, gain } = burst;
  const start = Math.floor(at * rate);
  const rise = Math.max(1, attack * rate);
  const fall = Math.exp(-6.9 / (decay * rate));
  const smoothHigh = 1 - Math.exp((-2 * Math.PI * high) / rate);
  const smoothLow = 1 - Math.exp((-2 * Math.PI * low) / rate);
  let a = 0;
  let b = 0;
  let level = gain * 2.4;
  const end = Math.min(out.length, start + Math.ceil(rise + decay * rate * 1.2));
  for (let i = start; i < end; i++) {
    a += (noise() * 2 - 1 - a) * smoothHigh;
    b += (a - b) * smoothLow;
    const age = i - start;
    if (age > rise) level *= fall;
    out[i] += (a - b) * level * Math.min(1, age / rise);
  }
};

/** Scale to a peak and close the last few milliseconds. */
export const finish = (out: Float32Array, rate: number, peak: number): Float32Array => {
  let largest = 0;
  for (const value of out) largest = Math.max(largest, Math.abs(value));
  const scale = largest > 0 ? peak / largest : 0;
  const tail = Math.min(out.length, Math.floor(0.005 * rate));
  for (let i = 0; i < out.length; i++) {
    out[i] *= scale * Math.min(1, (out.length - 1 - i) / tail);
  }
  return out;
};
