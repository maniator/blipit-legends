/** Keeps track of one-shots so they can all be let go at once. */
export interface Sounding {
  start(
    source: AudioBufferSourceNode,
    options: { gain: number; destination: AudioNode; when?: number; onEnd?: () => void },
  ): GainNode;
  /** Fades and stops everything, including what has not started yet. */
  flush(seconds: number): void;
}

export const createSounding = (ctx: BaseAudioContext): Sounding => {
  const active = new Map<AudioBufferSourceNode, GainNode>();
  return {
    start: (source, { gain, destination, when = ctx.currentTime, onEnd }) => {
      const level = ctx.createGain();
      level.gain.value = Math.max(0, gain);
      source.connect(level).connect(destination);
      active.set(source, level);
      source.onended = () => {
        active.delete(source);
        level.disconnect();
        onEnd?.();
      };
      source.start(Math.max(ctx.currentTime, when));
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
