/** Turns spoken syllables into sung ones: each pitch period is re-spaced to the written note. */
import { createNoise, prepareVoice } from "./dsp.mjs";
import { SINGERS, SONG, SONG_SECONDS, syllableLine } from "./song.mjs";

const RATE = 24000;
const FRAME = 240;

/** Pitch period in samples every 10 ms; 0 where the sound has no pitch. */
const trackPeriods = (wave) => {
  const periods = [];
  for (let from = 0; from + 1200 < wave.length; from += FRAME) {
    let best = 0;
    let bestLag = 0;
    for (let lag = 60; lag <= 340; lag++) {
      let cross = 0;
      let a = 1e-6;
      let b = 1e-6;
      for (let i = 0; i < 700; i += 2) {
        const x = wave[from + i];
        const y = wave[from + i + lag] ?? 0;
        cross += x * y;
        a += x * x;
        b += y * y;
      }
      // Lean toward the shorter period, so an octave below is not mistaken for the pitch.
      const score = cross / Math.sqrt(a * b) - lag * 0.0003;
      if (score > best) [best, bestLag] = [score, lag];
    }
    periods.push(best > 0.6 ? bestLag : 0);
  }
  return periods;
};

/** Longest pitched stretch: the vowel, which is the part a singer holds. */
const findVowel = (periods) => {
  let [start, end] = [0, 0];
  for (let i = 0; i < periods.length; i++) {
    let j = i;
    while (j < periods.length && periods[j]) j++;
    if (j - i > end - start) [start, end] = [i, j];
    i = j;
  }
  return end - start < 3 ? null : { start: start * FRAME, end: end * FRAME };
};

export const analyze = (spoken) => {
  const wave = prepareVoice(spoken, RATE, 0.3);
  const periods = trackPeriods(wave);
  return { wave, periods, vowel: findVowel(periods) };
};

/** Adds one sung note to `out`; `at` is when the vowel lands. */
const singNote = (out, syllable, { at, seconds, hz, vibrato, gain }) => {
  const { wave, periods, vowel } = syllable;
  if (!vowel) return;
  const lead = Math.min(vowel.start, 0.14 * RATE);
  const tail = Math.min(wave.length - vowel.end, 0.1 * RATE);
  const length = vowel.end - vowel.start;
  // Glide through the start and end of the vowel as spoken; hold its middle.
  const edge = length * 0.3;
  const held = Math.max(length * 0.4, seconds * RATE - tail - 2 * edge);
  const total = lead + 2 * edge + held + tail;
  const source = (t) => {
    const v = t - lead;
    if (v < edge) return vowel.start + v;
    if (v < edge + held) return vowel.start + edge + ((v - edge) / held) * (length - 2 * edge);
    return vowel.end - edge + (v - edge - held);
  };
  const begin = at * RATE - lead;
  for (let t = 0; t < total; ) {
    let center = source(t);
    const period = periods[Math.min(periods.length - 1, Math.floor(center / FRAME))];
    const wobble = 1 + vibrato * Math.sin((2 * Math.PI * 5.2 * t) / RATE) * Math.min(1, t / 9000);
    const step = period ? RATE / (hz * wobble) : 100;
    const reach = period || 100;
    if (period) {
      // Center on the strongest point of the period, so neighbors line up.
      let peak = -Infinity;
      let where = center;
      for (let i = Math.floor(center - period / 2); i < center + period / 2; i++) {
        if ((wave[i] ?? 0) > peak) [peak, where] = [wave[i] ?? 0, i];
      }
      center = where;
    }
    const from = Math.round(begin + t - reach);
    const middle = Math.round(center) - reach;
    const swell = Math.min(1, (total - t) / 1500);
    for (let i = 0; i < 2 * reach; i++) {
      const index = from + i;
      if (index < 0 || index >= out.length) continue;
      const window = 0.5 - 0.5 * Math.cos((Math.PI * i) / reach);
      out[index] += (wave[middle + i] ?? 0) * window * gain * swell;
    }
    t += step;
  }
};

/** One person singing the whole chorus, a little off in their own way. */
export const singSong = (syllables, octave, { seed, size }) => {
  const noise = createNoise(seed);
  const out = new Float32Array(Math.ceil((SONG_SECONDS + 1) * RATE * size));
  const lateness = (noise() - 0.4) * 0.07;
  const sharpness = (noise() - 0.5) * 0.35;
  for (const note of SONG) {
    const cents = sharpness + (noise() - 0.5) * 0.35;
    singNote(out, syllables[note.syllable], {
      // `size` is undone when the voice is mixed at that pitch.
      at: (note.at + 0.15 + lateness + (noise() - 0.5) * 0.03) * size,
      seconds: note.seconds * 0.93 * size,
      hz: (440 * 2 ** ((note.midi + octave + cents - 69) / 12)) / size,
      vibrato: noise() * 0.008,
      gain: 0.8 + noise() * 0.3,
    });
  }
  return out;
};

export const loadChoir = async (speak) => {
  const choir = [];
  for (const [voice, octave] of SINGERS) {
    const syllables = {};
    for (const { syllable } of SONG) {
      syllables[syllable] ??= analyze(await speak(...syllableLine(syllable, voice)));
    }
    choir.push({ octave, syllables });
  }
  return choir;
};
