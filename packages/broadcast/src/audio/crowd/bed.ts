import type { ClipLibrary, ClipName } from "../clips";

/** The hum that never stops: conversation when little is happening, a buzz when much is. */
export interface CrowdBed {
  setExcitement(level: number): void;
  /** A swell after something happened, settling over several seconds. */
  lift(amount: number): void;
  /** Ends a swell early, after a skip. */
  calm(): void;
  setRunning(running: boolean): void;
}

/** Matches LOOP_MARGIN in scripts/broadcast/audio/crowd.mjs. */
const LOOP_MARGIN = 0.5;
const RESTING_EXCITEMENT = 0.25;

interface Layer {
  clip: ClipName;
  /** Seconds of steady loop inside the margins. */
  seconds: number;
  level: (excitement: number) => number;
  /** Slow wandering, so the hum is never flat. */
  driftHz: number;
}

const LAYERS: readonly Layer[] = [
  {
    clip: "bed_low",
    seconds: 17,
    level: (e) => 0.75 * Math.cos((e * Math.PI) / 2) + 0.2,
    driftHz: 0.047,
  },
  {
    clip: "bed_high",
    seconds: 13,
    level: (e) => 1.6 * Math.sin((e * Math.PI) / 2) ** 1.4,
    driftHz: 0.071,
  },
];
const DRIFT = 0.14;

export const createBed = (
  ctx: BaseAudioContext,
  clips: ClipLibrary,
  output: AudioNode,
): CrowdBed => {
  let excitement = RESTING_EXCITEMENT;
  const playing = new Map<Layer, { level: GainNode; stop: () => void }>();

  const start = (layer: Layer): void => {
    const buffer = clips.get(layer.clip);
    if (!buffer || playing.has(layer)) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP_MARGIN;
    source.loopEnd = LOOP_MARGIN + layer.seconds;
    const drift = ctx.createGain();
    const wander = ctx.createOscillator();
    wander.frequency.value = layer.driftHz;
    const depth = ctx.createGain();
    depth.gain.value = DRIFT;
    wander.connect(depth).connect(drift.gain);
    const level = ctx.createGain();
    level.gain.value = 0;
    level.gain.setTargetAtTime(layer.level(excitement), ctx.currentTime, 0.6);
    source.connect(drift).connect(level).connect(output);
    source.start(ctx.currentTime, LOOP_MARGIN);
    wander.start();
    playing.set(layer, {
      level,
      stop: () => {
        source.stop();
        wander.stop();
        level.disconnect();
      },
    });
  };

  const settle = (when: number, seconds: number): void =>
    playing.forEach(({ level }, layer) =>
      level.gain.setTargetAtTime(layer.level(excitement), when, seconds),
    );

  return {
    setExcitement: (next) => {
      const clamped = Math.max(0, Math.min(1, next));
      if (clamped === excitement) return;
      excitement = clamped;
      settle(ctx.currentTime, 1.2);
    },
    lift: (amount) => {
      if (amount <= 0) return;
      const now = ctx.currentTime;
      const peak = Math.min(1, excitement + amount * 0.7);
      playing.forEach(({ level }, layer) => {
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(layer.level(peak), now, 0.35);
      });
      settle(now + 1.5 + 3 * amount, 3);
    },
    calm: () => {
      playing.forEach(({ level }) => level.gain.cancelScheduledValues(ctx.currentTime));
      settle(ctx.currentTime, 0.3);
    },
    setRunning: (running) => {
      if (running) {
        LAYERS.forEach(start);
        return;
      }
      playing.forEach(({ stop }) => stop());
      playing.clear();
    },
  };
};
