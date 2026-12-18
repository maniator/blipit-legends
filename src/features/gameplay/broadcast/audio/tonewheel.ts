import type { OrganNote, Performance } from "./score";

export const SAMPLE_RATE = 22050;
const size = 4096;
const mask = size - 1;
const sine = Float32Array.from({ length: size }, (_, i) => Math.sin((i * Math.PI * 2) / size));

// Separate manuals let the melody sing above the softer accompaniment.
// The table's first harmonic is the 16-foot stop, an octave below concert pitch.
const stops = {
  upper: [0.42, 1, 0.35, 0.65, 0, 0.41, 0, 0.24, 0, 0.055, 0, 0.08, 0, 0, 0, 0.058],
  lower: [0.18, 1, 0.11, 0.46, 0, 0.13, 0, 0.09],
  pedal: [0.32, 1, 0, 0.25, 0, 0.17],
};
const level = { upper: 0.242, lower: 0.114, pedal: 0.207 };

function drawbars(register: number[], brightness: number) {
  const wave = new Float32Array(size);
  register.forEach((volume, index) => {
    if (!volume) return;
    const gain = index < 2 ? volume : volume * brightness;
    const phase = (index * index * 331) & mask;
    for (let i = 0; i < size; i++) wave[i] += gain * sine[(phase + i * (index + 1)) & mask];
  });
  return wave;
}

interface Key {
  samples: Float32Array;
  wave: Float32Array;
}

function strike({ samples, wave }: Key, note: OrganNote) {
  const { pitch, manual, strength, at, duration } = note;
  const begin = Math.round(at * SAMPLE_RATE);
  const length = Math.min(samples.length - begin, Math.floor(duration * SAMPLE_RATE));
  const gain = level[manual] * strength;
  const increment = (220 * 2 ** ((pitch - 69) / 12) * size) / SAMPLE_RATE;
  // Free-running tone rods. Repeated keys do not retrigger at identical phase.
  let phase = (begin * increment) % size;
  let percussion = manual === "upper" ? 0.41 : 0;
  for (let i = 0; i < length; i++) {
    const touch = Math.min(1, i / 77, (length - i) / 516);
    const click = Math.max(0, 1 - i / 180) * sine[(i * i * 9) & mask] * 0.24;
    const transient = percussion * sine[(phase * 6) & mask] + click;
    samples[begin + i] += (wave[phase & mask] + transient) * touch * gain;
    percussion *= 0.9988;
    phase += increment;
  }
}

/** A moving horn adds a little Doppler shift and tremolo. The direct path
 * stays present. Short reflections put the cabinet out in the stands. */
function cabinet(samples: Float32Array, rotor: number) {
  const increment = (rotor * size) / SAMPLE_RATE;
  for (let i = samples.length - 1; i >= 0; i--) {
    const phase = i * increment;
    const delay = 6 + sine[phase & mask] * 3.8;
    const index = i - Math.ceil(delay);
    const far =
      index < 0 ? 0 : samples[index] + (samples[index + 1] - samples[index]) * (i - delay - index);
    const horn = far * (0.76 + 0.11 * sine[(phase + size / 4) & mask]);
    const echo =
      (i >= 1280 ? samples[i - 1280] * 0.17 : 0) +
      (i >= 2700 ? samples[i - 2700] * 0.115 : 0) +
      (i >= 4260 ? samples[i - 4260] * 0.066 : 0);
    const signal = samples[i] * 0.24 + horn + echo;
    const fade = Math.min(1, (samples.length - 1 - i) / 1600);
    samples[i] = (signal * fade) / Math.sqrt(1 + 1.25 * signal * signal);
  }
}

export function organSamples(piece: Performance) {
  const samples = new Float32Array(Math.ceil(piece.seconds * SAMPLE_RATE));
  const waves = {
    upper: drawbars(stops.upper, piece.voice.brightness),
    lower: drawbars(stops.lower, piece.voice.brightness),
    pedal: drawbars(stops.pedal, 1),
  };
  for (const note of piece.notes) strike({ samples, wave: waves[note.manual] }, note);
  cabinet(samples, piece.voice.rotor);
  samples[samples.length - 1] = 0;
  return samples;
}
