/** Keeps track of one-shots so they can all be let go at once. */
export interface Sounding {
  start(
    source: AudioBufferSourceNode,
    options: {
      gain: number;
      destination: AudioNode;
      when?: number;
      /** Only this stretch of the recording. */
      part?: { from: number; seconds: number };
      onEnd?: () => void;
    },
  ): GainNode;
  /** Fades and stops everything, including what has not started yet. */
  flush(seconds: number): void;
  /** How many are playing or waiting to. */
  count(): number;
}

/** Lets an event through once per interval, so a burst of late cues does not stack up. */
export const createGate = (now: () => number) => {
  const last = new Map<string, number>();
  return {
    pass: (key: string, seconds: number): boolean => {
      const at = last.get(key);
      if (at !== undefined && now() - at < seconds) return false;
      last.set(key, now());
      return true;
    },
  };
};

export const createSounding = (ctx: BaseAudioContext): Sounding => {
  const active = new Map<AudioBufferSourceNode, GainNode>();
  return {
    count: () => active.size,
    start: (source, { gain, destination, when = ctx.currentTime, part, onEnd }) => {
      const level = ctx.createGain();
      level.gain.value = Math.max(0, gain);
      source.connect(level).connect(destination);
      active.set(source, level);
      source.onended = () => {
        active.delete(source);
        level.disconnect();
        onEnd?.();
      };
      const at = Math.max(ctx.currentTime, when);
      if (part) source.start(at, part.from, part.seconds);
      else source.start(at);
      return level;
    },
    flush: (seconds) => {
      const now = ctx.currentTime;
      active.forEach((level, source) => {
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(0, now, seconds / 4);
        source.stop(now + seconds);
      });
      active.clear();
    },
  };
};
