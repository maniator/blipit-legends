import { SAMPLE_RATE } from "./kokoro";

/** Plays one clip at a time into the mixer, with short fades and exact pause and resume. */
export interface ClipPlayer {
  play(samples: Float32Array | AudioBuffer, output: AudioNode, signal: AbortSignal): Promise<void>;
  setPaused(paused: boolean): void;
  setVolume(volume: number): void;
  stop(): void;
}

const FADE_S = 0.015;

export const createClipPlayer = (): ClipPlayer => {
  let volume = 1;
  let paused = false;
  let playing: { stop: () => void; pause: () => void; resume: () => void } | null = null;
  let gainNode: GainNode | null = null;

  return {
    play: (samples, output, signal) =>
      new Promise((resolve) => {
        if (signal.aborted) return resolve();
        const context = output.context;
        let buffer: AudioBuffer;
        if (samples instanceof Float32Array) {
          buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
          buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
        } else buffer = samples;
        const gain = context.createGain();
        gain.gain.value = volume;
        gain.connect(output);
        gainNode = gain;
        let source: AudioBufferSourceNode | null = null;
        let offset = 0;
        let startedAt = 0;

        const finish = () => {
          signal.removeEventListener("abort", stop);
          if (gainNode === gain) {
            gainNode = null;
            playing = null;
          }
          // Leave time for the fade before disconnecting.
          setTimeout(() => gain.disconnect(), 150);
          resolve();
        };
        const begin = () => {
          const next = context.createBufferSource();
          next.buffer = buffer;
          next.connect(gain);
          next.onended = () => source === next && finish();
          next.start(0, offset);
          startedAt = context.currentTime;
          source = next;
        };
        const pause = () => {
          const current = source;
          source = null;
          if (!current) return;
          offset += context.currentTime - startedAt;
          gain.gain.setTargetAtTime(0, context.currentTime, FADE_S);
          current.stop(context.currentTime + FADE_S * 5);
        };
        const stop = () => {
          pause();
          finish();
        };
        const resume = () => {
          if (source) return;
          if (offset >= buffer.duration) return finish();
          gain.gain.cancelScheduledValues(context.currentTime);
          gain.gain.setTargetAtTime(volume, context.currentTime, FADE_S);
          begin();
        };
        playing = { stop, pause, resume };
        signal.addEventListener("abort", stop, { once: true });
        if (!paused) begin();
      }),
    setPaused(next) {
      if (next === paused) return;
      paused = next;
      if (next) playing?.pause();
      else playing?.resume();
    },
    setVolume(next) {
      volume = next;
      if (gainNode && !paused) {
        gainNode.gain.setTargetAtTime(next, gainNode.context.currentTime, FADE_S);
      }
    },
    stop: () => playing?.stop(),
  };
};
