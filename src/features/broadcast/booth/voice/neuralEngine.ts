import type { BoothLine, VoiceEngine } from "@feat/broadcast/booth/types";

import { PRIORITY } from "../writer/context";
import { estimateSeconds } from "../writer/words";
import { createPausableTimers, until } from "./pausable";
import { createClipPlayer } from "./playback";
import type { SpeechJob } from "./protocol";
import type { SynthPool, SynthPoolOptions } from "./synthPool";
import { createSynthPool, planWorkers } from "./synthPool";

export interface NeuralOptions extends Omit<SynthPoolOptions, "onFailure" | "onClip"> {
  /** Where speech goes, normally `StadiumAudio.boothInput`. Null until audio is unlocked. */
  output: () => AudioNode | null;
  /** Called once if this device cannot keep up or the model will not start. */
  onUnusable: (reason: string, slow?: boolean) => void;
  /** Called once if this device makes speech comfortably faster than it is spoken. */
  onProven?: () => void;
}

/** How long to hold for audio still being made. A late call is worse than none. */
const CALL_GRACE_MS = 900;
const TALK_GRACE_MS = 2200;
/** This many late lines in a row means the device is too slow after all. */
const MISSES_ALLOWED = 3;
/** Clips timed before judging the device. The one before them is slower, and not counted. */
const TRIAL_CLIPS = 4;
/** Making a clip may take this share of its length. The game needs the rest of the device. */
const COMFORTABLE = 0.6;
export const TOO_SLOW = "This device is too slow for the studio voices.";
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
  const { output, onUnusable, onProven, ...poolOptions } = options;
  const timers = createPausableTimers();
  const player = createClipPlayer();
  const workers = poolOptions.plan?.workers ?? planWorkers().workers;
  let clips = 0;
  let made = 0;
  let lasts = 0;
  let judged = false;
  const giveUp = () => {
    judged = true;
    onUnusable(TOO_SLOW, true);
  };
  const time = (madeInS: number, lastsS: number) => {
    // A page in the background is slowed down by the browser, which says nothing of the device.
    if (judged || document.hidden || clips++ === 0) return;
    made += madeInS / workers;
    lasts += lastsS;
    if (clips <= TRIAL_CLIPS) return;
    judged = true;
    if (made <= lasts * COMFORTABLE) onProven?.();
    else giveUp();
  };
  const pool = createSynthPool({
    ...poolOptions,
    onFailure: (reason) => onUnusable(reason),
    onClip: time,
  });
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
      if (pool.isReady() && ++misses === MISSES_ALLOWED) {
        giveUp();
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
