import type { BoothLine, VoiceEngine } from "@feat/broadcast/booth/types";

import { PRIORITY } from "../writer/context";
import { estimateSeconds } from "../writer/words";
import { createPausableTimers, until } from "./pausable";
import { createClipPlayer } from "./playback";
import type { SpeechJob } from "./protocol";
import type { SynthPool, SynthPoolOptions } from "./synthPool";
import { createSynthPool } from "./synthPool";

export interface NeuralOptions extends Omit<SynthPoolOptions, "onFailure"> {
  /** Where speech goes, normally `StadiumAudio.boothInput`. Null until audio is unlocked. */
  output: () => AudioNode | null;
  /** Called once if this device cannot keep up or the model will not start. */
  onUnusable: (reason: string) => void;
}

/** How long to hold for audio still being made. A late call is worse than none. */
const CALL_GRACE_MS = 900;
const TALK_GRACE_MS = 2200;
/** This many late lines in a row means the device is too slow, not merely warming up. */
const MISSES_ALLOWED = 8;
const SPLIT_OVER = 70;
const MIN_PART = 24;

/** Long lines are made a sentence or two at a time, so the first words are ready sooner. */
export const splitForSpeech = (text: string): string[] => {
  if (text.length <= SPLIT_OVER) return [text];
  const parts: string[] = [];
  for (const sentence of text.match(/[^.!?…]+[.!?…]+/g) ?? [text]) {
    const previous = parts[parts.length - 1];
    if (previous !== undefined && previous.length < MIN_PART) {
      parts[parts.length - 1] = `${previous} ${sentence.trim()}`;
    } else parts.push(sentence.trim());
  }
  if (parts.length > 1 && parts[parts.length - 1].length < MIN_PART) {
    const tail = parts.pop();
    parts[parts.length - 1] += ` ${tail}`;
  }
  return parts;
};

const jobsFor = ({ text, speaker, energy }: BoothLine): SpeechJob[] =>
  splitForSpeech(text).map((part) => ({ text: part, speaker, energy }));

/** Waits for a clip, but not for ever. */
const requestInTime = async (
  pool: SynthPool,
  job: SpeechJob,
  graceMs: number,
  signal: AbortSignal,
): Promise<Float32Array | null> => {
  const patience = new AbortController();
  const lose = () => patience.abort();
  signal.addEventListener("abort", lose, { once: true });
  const timer = setTimeout(lose, graceMs);
  const samples = await pool.request(job, patience.signal);
  clearTimeout(timer);
  signal.removeEventListener("abort", lose);
  return samples;
};

export const createNeuralEngine = (options: NeuralOptions): VoiceEngine => {
  const { output, onUnusable, ...poolOptions } = options;
  const timers = createPausableTimers();
  const player = createClipPlayer();
  const pool = createSynthPool({ ...poolOptions, onFailure: onUnusable });
  let volume = 1;
  let misses = 0;

  return {
    kind: "neural",
    whenReady: (signal) =>
      until(() => volume === 0 || (pool.isReady() && output() !== null), signal),
    async prepare(line, signal) {
      if (volume > 0) await Promise.all(jobsFor(line).map((job) => pool.request(job, signal)));
    },
    async speak(line, signal) {
      if (signal.aborted) return false;
      const muted = volume === 0;
      const node = muted ? null : output();
      if (!node) {
        await timers.wait(estimateSeconds(line.text) * 1000, signal);
        return muted && !signal.aborted;
      }

      const grace = line.priority >= PRIORITY.call ? CALL_GRACE_MS : TALK_GRACE_MS;
      const began = performance.now();
      let spoke = false;
      let complete = true;
      for (const job of jobsFor(line)) {
        const samples = await requestInTime(pool, job, spoke ? TALK_GRACE_MS : grace, signal);
        if (!samples || signal.aborted) {
          complete = false;
          break;
        }
        spoke = true;
        await player.play(samples, node, signal);
      }
      if (signal.aborted) return false;
      if (spoke) {
        misses = 0;
        return complete;
      }
      if (pool.isReady() && ++misses >= MISSES_ALLOWED) {
        onUnusable("This device is too slow for the studio voices.");
        return false;
      }
      // Keep the caption up for as long as the line would have taken.
      const left = estimateSeconds(line.text) * 1000 - (performance.now() - began);
      await timers.wait(left, signal);
      return false;
    },
    setPaused(paused) {
      timers.setPaused(paused);
      player.setPaused(paused);
    },
    setVolume(next) {
      volume = Math.max(0, Math.min(1, next));
      player.setVolume(volume);
      if (volume === 0) player.stop();
    },
    dispose() {
      player.stop();
      timers.dispose();
      pool.dispose();
    },
  };
};
