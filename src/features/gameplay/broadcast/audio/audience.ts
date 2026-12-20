import type { Performance } from "./score";
import { SAMPLE_RATE } from "./tonewheel";

type Recording = Pick<AudioBuffer, "getChannelData" | "sampleRate">;
export interface AudienceRecordings {
  applause?: Recording;
  cheer?: Recording;
}

export interface AudienceBeat {
  /** Visual participation continues even when the crowd is muted. */
  audible?: boolean;
  /** Keep hands raised through a group of claps instead of dropping to the lap. */
  ready: number;
  clap: number;
  cheer: number;
}

/** The renderer reads this on the same Web Audio clock that plays the answers.
 * Start raising hands before the transient and ease them apart after it. */
export function audienceAt(piece: Performance, seconds: number): AudienceBeat | undefined {
  if (seconds >= piece.seconds) return;
  let clap = 0;
  let ready = 0;
  let cheer = 0;
  for (const beat of piece.responses) {
    const age = seconds - beat.at;
    if (beat.kind === "clap") {
      ready = Math.max(ready, Math.min(1, (0.51 - Math.abs(age)) / 0.26));
      clap = Math.max(clap, 1 - Math.abs(age) / (age < 0 ? 0.163 : 0.19));
    } else cheer = Math.max(cheer, Math.min(1, age / 0.18, (0.85 - age) / 0.42));
  }
  if (ready || cheer)
    return { ready, clap, cheer: Math.min(cheer, (piece.seconds - seconds) / 0.14) };
}

// Phase modulation supplies a noise transient without drawing simulation RNG.
function hands(sample: number) {
  const burst = (i: number) => Math.sin(39 * Math.sin(i * 0.47) + 23 * Math.sin(i * 0.79));
  return (burst(sample) + 0.65 * burst(sample + 1) - 0.6 * burst(sample + 4)) * 0.12;
}

// A section starts together, but hands and their reflections arrive across
// about a tenth of a second. Preserve the pulse without a single close crack.
function section(time: number, beat: number) {
  const strike = (t: number) => (t <= 0 ? 0 : Math.min(1, t / 0.013) * Math.exp(-t * 13));
  return (
    0.55 * strike(time) +
    0.49 * strike(time - 0.017 - (beat % 3) * 0.006) +
    0.35 * strike(time - 0.046) +
    0.31 * strike(time - 0.083 - (beat % 2) * 0.01)
  );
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
    const brightness = [0.32, 0.37, 0.29, 0.38][number % 4];
    const length = Math.min(pcm.length - start, Math.floor((cheering ? 1.32 : 0.33) * SAMPLE_RATE));
    let room = 0;
    for (let i = 0; i < length; i++) {
      const time = i / SAMPLE_RATE;
      const index = Math.floor((time + offset) * rate);
      const sample = data?.[index] ?? 0;
      const fade = Math.min(1, (length - i - 1) / (cheering ? 9220 : 2630));
      const attack = Math.min(1, i / 2180);
      const hit = hands(i + number * 2017);
      // Attenuate the brittle high end of a nearby hand in the distant stands.
      room += brightness * (hit - room);
      const clap = 0.27 * (sample - 0.55 * (data?.[index - 4] ?? 0)) + room * 0.88;
      const swell = data ? 1.29 * sample : hit * 0.3;
      const signal =
        pcm[start + i] + fade * (cheering ? attack * swell : clap * section(time, number));
      pcm[start + i] = signal / Math.sqrt(1 + 1.45 * signal * signal);
    }
  });
  return pcm;
}
