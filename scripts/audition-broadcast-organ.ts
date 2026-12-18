/** Local listening reel. Usage: yarn tsx scripts/audition-broadcast-organ.ts <output.wav> [home-team-id] */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

import { audienceSamples } from "../src/features/gameplay/broadcast/audio/audience";
import { MUSIC_GAIN, REACTION_GAIN } from "../src/features/gameplay/broadcast/audio/mixer";
import type { Song } from "../src/features/gameplay/broadcast/audio/repertoire";
import { arrange } from "../src/features/gameplay/broadcast/audio/score";
import { organSamples, SAMPLE_RATE } from "../src/features/gameplay/broadcast/audio/tonewheel";

const [, , output, park = "Comets"] = process.argv;
if (!output?.endsWith(".wav")) throw new Error("Choose an output .wav path.");
const format = ["-f", "f32le", "-ar", String(SAMPLE_RATE), "-ac", "1"];
function decode(name: string) {
  const source = resolve("public/broadcast/audio/v1", name + ".mp3");
  const audio = execFileSync("ffmpeg", ["-v", "error", "-i", source, ...format, "pipe:1"]);
  const samples = new Float32Array(audio.buffer, audio.byteOffset, audio.length / 4);
  return { sampleRate: SAMPLE_RATE, getChannelData: () => samples };
}
const recordings = { applause: decode("applause"), cheer: decode("cheer") };
const set: [Song, number][] = [
  ["opening", 0],
  ["entrance", 2],
  ["strikeout", 1],
  ["break", 1],
  ["entrance", 3],
  ["tension", 4],
  ["run", 0],
  ["break", 10],
  ["defense", 1],
  ["stretch", 0],
  ["homer", 2],
  ["victory", 1],
  ["closing", 0],
];
const recordingsOut: Buffer[] = [];
let seconds = 0;
for (const [song, version] of set) {
  const piece = arrange({ park, song, version });
  const organ = organSamples(piece);
  const answer = audienceSamples(piece, recordings);
  // Monitor the organ and audience buses alone with equal fader settings.
  const mix = organ.map(
    (value, i) => 0.6 * value + answer[i] * ((0.6 * REACTION_GAIN) / MUSIC_GAIN),
  );
  process.stdout.write(`${seconds.toFixed(2)} ${song} ${version + 1}\n`);
  const gap = new Float32Array(Math.round(SAMPLE_RATE * 0.45));
  recordingsOut.push(Buffer.from(mix.buffer), Buffer.from(gap.buffer));
  seconds += (mix.length + gap.length) / SAMPLE_RATE;
}
execFileSync(
  "ffmpeg",
  ["-v", "error", "-n", ...format, "-i", "pipe:0", "-c:a", "pcm_s16le", resolve(output)],
  {
    input: Buffer.concat(recordingsOut),
  },
);
