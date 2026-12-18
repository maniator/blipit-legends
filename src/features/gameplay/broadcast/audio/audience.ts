import type { Performance } from "./score";
import { SAMPLE_RATE } from "./tonewheel";

type Recording = Pick<AudioBuffer, "getChannelData" | "sampleRate">;
export interface AudienceRecordings {
  applause?: Recording;
  cheer?: Recording;
}

export interface AudienceBeat {
  clap: number;
  cheer: number;
}

/** The renderer reads this on the same Web Audio clock that plays the answers.
 * Start raising hands before the transient and ease them apart after it. */
export function audienceAt(piece: Performance, seconds: number): AudienceBeat | undefined {
  if (seconds >= piece.seconds) return;
  let clap = 0;
  let cheer = 0;
  for (const beat of piece.responses) {
    const age = seconds - beat.at;
    if (beat.kind === "clap") clap = Math.max(clap, 1 - Math.abs(age) / (age < 0 ? 0.163 : 0.19));
    else cheer = Math.max(cheer, Math.min(1, age / 0.18, (0.85 - age) / 0.42));
  }
  if (clap || cheer) return { clap, cheer: Math.min(cheer, (piece.seconds - seconds) / 0.14) };
}

// Several short, overlapping bursts approximate hands arriving a few ms apart.
// Phase modulation supplies a noise transient without drawing simulation RNG.
function hands(sample: number) {
  const burst = (i: number) => Math.sin(39 * Math.sin(i * 0.47) + 23 * Math.sin(i * 0.79));
  return (burst(sample) + 0.65 * burst(sample + 1) - 0.6 * burst(sample + 4)) * 0.12;
}

/** Use short changing attacks from the existing CC0 stadium recordings. On an
 * offline miss the synthesized handclaps can still answer the organ by themselves. */
export function audienceSamples(piece: Performance, { applause, cheer }: AudienceRecordings) {
  const pcm = new Float32Array(Math.ceil(piece.seconds * SAMPLE_RATE));
  piece.responses.forEach(({ kind, at }, number) => {
    const cheering = kind === "cheer";
    const source = cheering ? cheer : applause;
    const data = source?.getChannelData(0);
    const rate = source?.sampleRate ?? SAMPLE_RATE;
    const offset = cheering ? 1.03 : [0.523, 0.756, 1.061, 0.863][number % 4];
    const start = Math.round(at * SAMPLE_RATE);
    const length = Math.min(pcm.length - start, Math.floor((cheering ? 1.32 : 0.33) * SAMPLE_RATE));
    for (let i = 0; i < length; i++) {
      const time = i / SAMPLE_RATE;
      const index = Math.floor((time + offset) * rate);
      const sample = data?.[index] ?? 0;
      const fade = Math.min(1, (length - i - 1) / (cheering ? 9220 : 2630));
      const attack = Math.min(1, i / (cheering ? 1740 : 65));
      const hit = hands(i + number * 2017);
      const impulse = Math.exp(-time * (13 + (number % 3)));
      const clap = sample - 0.72 * (data?.[index - 4] ?? 0) + hit * (data ? 0.59 : 1);
      const swell = data ? 1.6 * sample : hit * 0.37;
      const signal = pcm[start + i] + attack * fade * (cheering ? swell : clap * impulse);
      pcm[start + i] = signal / Math.sqrt(1 + 1.45 * signal * signal);
    }
  });
  return pcm;
}
