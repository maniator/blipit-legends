/**
 * Makes the sound of the Gumlark studio's intro (src/shared/components/StudioIntro) from scratch:
 * hops, a bubble blown up, the pop, a note for each letter, and a chirp. The times match bigChew.ts.
 *
 *   yarn tsx scripts/music/studioIntro.ts /tmp/intro.wav
 *   ffmpeg -i /tmp/intro.wav -c:a libmp3lame -b:a 64k src/shared/components/StudioIntro/big-chew.mp3
 */
import { writeFileSync } from "node:fs";

const RATE = 48_000;
const SECONDS = 4.8;
const FULL_CIRCLE = Math.PI * 2;

const mix = new Float32Array(Math.ceil(SECONDS * RATE));

/** A sound's value over its life: `share` runs from 0 to 1, `t` in seconds from its start. */
type Shape = (share: number, t: number) => number;

const add = (start: number, seconds: number, sample: Shape) => {
  const first = Math.round(start * RATE);
  for (let i = 0; i < seconds * RATE && first + i < mix.length; i++)
    mix[first + i]! += sample(i / RATE / seconds, i / RATE);
};

let seed = 1;
/** Noise from -1 to 1, the same on every run. */
const noise = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 1073741823.5 - 1;
};

const rise = (share: number, speed: number) => Math.min(1, share * speed);
const fall = (share: number, speed: number) => Math.min(1, (1 - share) * speed);

interface Tone {
  start: number;
  seconds: number;
  pitch: Shape;
  volume: Shape;
  /** Overtones, which make it brighter. */
  brightness: number;
}
const tone = ({ start, seconds, pitch, volume, brightness }: Tone) => {
  let phase = 0;
  add(start, seconds, (share, t) => {
    phase += (FULL_CIRCLE * pitch(share, t)) / RATE;
    const overtones = Math.sin(2 * phase) + 0.4 * Math.sin(3 * phase);
    return volume(share, t) * (Math.sin(phase) + brightness * overtones);
  });
};

const landing = (start: number, loudness: number, pitch: number) =>
  tone({
    start,
    seconds: 0.2,
    pitch: (_, t) => pitch * Math.exp(-t * 12) + 55,
    volume: (share, t) => loudness * Math.exp(-t * 24) * (1 - share),
    brightness: 0.15,
  });

const blowUp = (start: number, seconds: number, loudness: number) => {
  tone({
    start,
    seconds,
    pitch: (share, t) =>
      170 * (980 / 170) ** (share * share * 0.6 + share * 0.4) * (1 + 0.012 * Math.sin(t * 62)),
    volume: (share) => loudness * Math.min(rise(share, 8), fall(share, 30)) * (0.45 + 0.55 * share),
    brightness: 0.18,
  });
  let air = 0;
  let rumble = 0;
  add(start, seconds, (share) => {
    air += (noise() - air) * (0.03 + 0.1 * share);
    rumble += (air - rumble) * 0.02;
    return (air - rumble) * loudness * 0.55 * Math.min(rise(share, 6), fall(share, 20));
  });
};

const pop = (start: number) => {
  let snap = 0;
  add(start, 0.16, (_, t) => {
    snap += (noise() - snap) * 0.55;
    return snap * 0.95 * Math.exp(-t * 48) * Math.min(1, t * 4000);
  });
  tone({
    start,
    seconds: 0.22,
    pitch: (_, t) => 620 * Math.exp(-t * 34) + 72,
    volume: (share, t) => 0.85 * Math.exp(-t * 17) * (1 - share),
    brightness: 0.1,
  });
};

const pluck = (start: number, pitch: number) =>
  tone({
    start,
    seconds: 0.55,
    pitch: () => pitch,
    volume: (share, t) => 0.17 * Math.exp(-t * 11) * Math.min(1, t * 600) * (1 - share),
    brightness: 0.3,
  });

const flutter = (start: number) => {
  let feathers = 0;
  add(start, 0.3, (share, t) => {
    feathers += (noise() - feathers) * 0.25;
    return feathers * 0.5 * Math.max(0, Math.sin(t * FULL_CIRCLE * 22)) * (1 - share);
  });
};

const smallBubble = (start: number) =>
  tone({
    start,
    seconds: 0.32,
    pitch: (share) => 300 + 420 * share,
    volume: (share) => 0.13 * Math.sin(share * 3.14) ** 0.6 * (1 - share * 0.4),
    brightness: 0.15,
  });

const chirp = (start: number) => {
  const swell = (share: number) => 0.13 * Math.sin(share * 3.14);
  tone({
    start,
    seconds: 0.075,
    pitch: (share) => 2300 * (1 + 0.35 * Math.sin(share * 3.14)),
    volume: swell,
    brightness: 0.05,
  });
  tone({
    start: start + 0.1,
    seconds: 0.1,
    pitch: (share) => 2300 * 1.18 * (1 + 0.4 * share - 0.55 * share * share),
    volume: swell,
    brightness: 0.05,
  });
};

/** C, D, E, G, A, C, E: one for each letter of the name. */
const LETTER_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5];

landing(0.3, 0.3, 210);
landing(0.61, 0.38, 190);
blowUp(0.86, 1.1, 0.3);
pop(1.995);
landing(2.5, 0.28, 190);
LETTER_NOTES.forEach((pitch, i) => pluck(2.48 + i * 0.055, pitch));
flutter(2.99);
smallBubble(3.42);
chirp(3.86);

const samples = Int16Array.from(mix, (value) => Math.tanh(value * 1.1) * 0.7 * 32767);
const header = Buffer.alloc(44);
header.write("RIFF", 0);
header.writeUInt32LE(36 + samples.byteLength, 4);
header.write("WAVEfmt ", 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // one channel
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(samples.byteLength, 40);

const target = process.argv[2];
if (!target) throw new Error("Say where the wav file goes");
writeFileSync(target, Buffer.concat([header, Buffer.from(samples.buffer)]));
