import { spawnSync } from "node:child_process";

export const RATE = 32000;

/** Repeatable noise, so a rebuild gives the same crowd. */
export const createNoise = (seed) => {
  let state = 0x811c9dc5;
  for (const c of seed) state = Math.imul(state ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
};

export const createStereo = (seconds) => [
  new Float32Array(Math.ceil(seconds * RATE)),
  new Float32Array(Math.ceil(seconds * RATE)),
];

/** Trims silence, lifts the shout range and levels, so quiet and loud voices sit together. */
export const prepareVoice = (wave, rate, shout) => {
  let peak = 0;
  for (const v of wave) peak = Math.max(peak, Math.abs(v));
  const gate = peak * 0.02;
  let from = 0;
  let to = wave.length - 1;
  while (from < to && Math.abs(wave[from]) < gate) from++;
  while (to > from && Math.abs(wave[to]) < gate) to--;
  const out = wave.slice(from, to + 1);
  const k = 1 - Math.exp((-2 * Math.PI * 1100) / rate);
  let low = 0;
  let energy = 0;
  for (let i = 0; i < out.length; i++) {
    low += (out[i] - low) * k;
    out[i] = low + (out[i] - low) * (1.3 + 3.2 * shout);
    energy += out[i] * out[i];
  }
  const scale = 0.12 / Math.sqrt(energy / out.length + 1e-9);
  const edge = Math.floor(0.01 * rate);
  for (let i = 0; i < out.length; i++) {
    out[i] =
      Math.tanh(out[i] * scale * (1 + shout)) * Math.min(1, i / edge, (out.length - i) / edge);
  }
  return out;
};

/** Mixes a mono sound into the scene; `pitch` also changes size, as it does for people. */
export const addSound = ([left, right], sound, options) => {
  const { at, gain, pan = 0, pitch = 1, rate = 24000, wrap = 0, distance = 0 } = options;
  const step = (rate / RATE) * pitch;
  const start = Math.floor(at * RATE);
  const length = Math.floor((sound.length - 2) / step);
  const l = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const r = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  const air = 1 - 0.8 * distance;
  let smooth = 0;
  for (let i = 0; i < length; i++) {
    let index = start + i;
    if (wrap) index %= wrap;
    else if (index >= left.length) break;
    const position = i * step;
    const j = Math.floor(position);
    const value = sound[j] + (sound[j + 1] - sound[j]) * (position - j);
    smooth += (value - smooth) * air;
    left[index] += smooth * l;
    right[index] += smooth * r;
  }
};

const fft = (re, im) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const cos = Float64Array.from({ length: half }, (_, k) => Math.cos((2 * Math.PI * k) / size));
    const sin = Float64Array.from({ length: half }, (_, k) => -Math.sin((2 * Math.PI * k) / size));
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const x = re[b] * cos[k] - im[b] * sin[k];
        const y = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
};

/** Circular when `wrap`, so a loop's tail lands on its own beginning. */
const convolve = (signal, impulse, wrap) => {
  const full = signal.length + impulse.length;
  let n = 1;
  while (n < full) n <<= 1;
  const [ar, ai, br, bi] = [0, 0, 0, 0].map(() => new Float64Array(n));
  ar.set(signal);
  br.set(impulse);
  fft(ar, ai);
  fft(br, bi);
  for (let i = 0; i < n; i++) {
    const re = ar[i] * br[i] - ai[i] * bi[i];
    ai[i] = -(ar[i] * bi[i] + ai[i] * br[i]);
    ar[i] = re;
  }
  fft(ar, ai);
  const out = new Float32Array(signal.length);
  for (let i = 0; i < full; i++) {
    if (i < out.length) out[i] += ar[i] / n;
    else if (wrap) out[i % out.length] += ar[i] / n;
  }
  return out;
};

/** The bowl of the stadium: early slaps and a dark tail. */
const stadium = (seconds, side) => {
  const noise = createNoise(`bowl${side}`);
  const out = new Float32Array(Math.floor(seconds * RATE));
  let smooth = 0;
  let energy = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    smooth += (noise() * 2 - 1 - smooth) * (0.75 - 0.5 * t);
    out[i] = smooth * Math.exp(-5.5 * t) * Math.min(1, i / (0.012 * RATE));
    energy += out[i] ** 2;
  }
  return out.map((v) => v / Math.sqrt(energy));
};

export const addStadium = (scene, { seconds = 1.5, dry = 0.55, wet = 0.6, wrap = false } = {}) =>
  scene.map((channel, side) => {
    const hall = convolve(channel, stadium(seconds, side), wrap);
    return channel.map((v, i) => v * dry + hall[i] * wet);
  });

/** Far-off thousands: voice-shaped noise that breathes. `envelope(t)` returns 0–1. */
export const addThrong = (scene, { seed, gain, envelope, brightness = 1 }) => {
  const seconds = scene[0].length / RATE;
  const swells = Array.from({ length: 5 }, (_, i) => {
    const phase = createNoise(`${seed}${i}`)() * 2 * Math.PI;
    // Whole cycles, so loops stay seamless.
    return (t) => Math.sin((2 * Math.PI * (i + 2) * t) / seconds + phase) / (i + 2);
  });
  scene.forEach((channel, side) => {
    const noise = createNoise(`${seed}|${side}`);
    const bands = [
      [480, 2.2, 0.8],
      [980, 2, 0.9],
      [1750, 1.7, 0.65 * brightness],
      [3000, 1.5, 0.4 * brightness],
    ].map(([hz, q, level]) => {
      const f = 2 * Math.sin((Math.PI * hz) / RATE);
      return { f, damp: 1 / q, level, low: 0, band: 0 };
    });
    for (let i = 0; i < channel.length; i++) {
      const t = i / RATE;
      const x = noise() * 2 - 1;
      let y = 0;
      for (const b of bands) {
        b.low += b.f * b.band;
        b.band += b.f * (x - b.low - b.damp * b.band);
        y += b.band * b.level;
      }
      const breath = 1 + 0.35 * swells.reduce((sum, s) => sum + s(t), 0);
      channel[i] += y * gain * breath * envelope(t);
    }
  });
};

/** Clears the rumble hundreds of overlapping chests leave behind, as a broadcast mixer would. */
const clearRumble = (channel, hz) => {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  const out = Float32Array.from(channel);
  for (let pass = 0; pass < 2; pass++) {
    // Settle on the end first, so loops do not click.
    let low = 0;
    for (let i = Math.max(0, out.length - (RATE >> 2)); i < out.length; i++)
      low += (out[i] - low) * k;
    for (let i = 0; i < out.length; i++) {
      low += (out[i] - low) * k;
      out[i] -= low;
    }
  }
  return out;
};

/** Level to a loudness target, with a soft ceiling. */
export const level = (source, rmsDb, { fade = 0, rumble = 240 } = {}) => {
  const scene = source.map((channel) => clearRumble(channel, rumble));
  // Loudness of the busiest 400 ms, so a clip's silence does not count.
  const window = Math.floor(0.4 * RATE);
  let loudest = 0;
  for (let from = 0; from + window <= scene[0].length; from += window >> 1) {
    let sum = 0;
    for (const channel of scene) for (let i = from; i < from + window; i++) sum += channel[i] ** 2;
    loudest = Math.max(loudest, sum / (window * scene.length));
  }
  const scale = 10 ** (rmsDb / 20) / Math.sqrt(loudest + 1e-12);
  const tail = fade * RATE;
  return scene.map((channel) =>
    channel.map((v, i) => {
      const x = v * scale * (tail ? Math.min(1, (channel.length - 1 - i) / tail) : 1);
      const size = Math.abs(x);
      return size < 0.6 ? x : Math.sign(x) * (0.6 + 0.3 * Math.tanh((size - 0.6) / 0.3));
    }),
  );
};

export const encode = (file, scene, bitrate) => {
  const frames = scene[0].length;
  const pcm = new Float32Array(frames * scene.length);
  scene.forEach((channel, c) => channel.forEach((v, i) => (pcm[i * scene.length + c] = v)));
  const args = ["-y", "-v", "error", "-f", "f32le", "-ar", `${RATE}`, "-ac", `${scene.length}`];
  const output = ["-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", bitrate, file];
  const result = spawnSync("ffmpeg", [...args, ...output], { input: Buffer.from(pcm.buffer) });
  if (result.status !== 0) throw new Error(result.stderr.toString());
};
