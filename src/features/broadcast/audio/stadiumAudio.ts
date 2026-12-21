import { fetchClip } from "./clips";
import type { Engine } from "./engine";
import { createEngine } from "./engine";
import type { AudioChannel, CreateStadiumAudio, StadiumAudio } from "./types";

const PAUSE_FADE = 0.08;
/** Lets the fade reach silence before the clock stops. */
const SUSPEND_DELAY_MS = 120;

const openContext = (): AudioContext | null => {
  const Constructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Constructor) return null;
  try {
    return new Constructor({ latencyHint: "interactive" });
  } catch {
    return null;
  }
};

/**
 * Stadium sound for Classic and 3D. Browsers allow no audio before a gesture, so everything is
 * remembered until `unlock` and one-shots before it are simply not heard.
 */
export const createStadiumAudio: CreateStadiumAudio = ({ identity }) => {
  let ctx: AudioContext | null = null;
  let engine: Engine | null = null;
  let paused = false;
  let disposed = false;
  let suspending: ReturnType<typeof setTimeout> | null = null;
  let listener: Parameters<StadiumAudio["setListener"]>[0] = null;
  let excitement: number | null = null;
  const volumes = new Map<AudioChannel, number>();

  const cancelSuspend = (): void => {
    if (suspending !== null) clearTimeout(suspending);
    suspending = null;
  };

  /** Starting or stopping the clock can be refused, for example during a phone call. */
  const settle = (change: Promise<void> | undefined): Promise<void> =>
    Promise.resolve(change).catch(() => undefined);

  const open = (): void => {
    ctx = openContext();
    if (!ctx) return;
    engine = createEngine({ ctx, identity, fetcher: fetchClip });
    volumes.forEach((volume, channel) => engine?.setVolume(channel, volume));
    engine.setListener(listener);
    if (excitement !== null) engine.setExcitement(excitement);
    if (paused) engine.setOpen(false, 0);
  };

  return {
    unlock: async () => {
      if (disposed) return;
      if (!ctx) open();
      if (!ctx || !engine) return;
      void engine.load();
      await settle(ctx.resume());
      // The gesture unlocks the context even when the broadcast itself is paused.
      if (paused && !disposed) await settle(ctx.suspend());
    },
    setVolume: (channel, volume) => {
      volumes.set(channel, volume);
      engine?.setVolume(channel, volume);
    },
    setPaused: (next) => {
      if (next === paused) return;
      paused = next;
      cancelSuspend();
      if (!ctx || !engine) return;
      if (!next) {
        void settle(ctx.resume());
        engine.setOpen(true, PAUSE_FADE);
        return;
      }
      engine.setOpen(false, PAUSE_FADE);
      suspending = setTimeout(() => {
        suspending = null;
        if (paused && !disposed) void settle(ctx?.suspend());
      }, SUSPEND_DELAY_MS);
    },
    flush: () => engine?.flush(),
    setListener: (pose) => {
      listener = pose;
      engine?.setListener(pose);
    },
    setExcitement: (level) => {
      excitement = level;
      engine?.setExcitement(level);
    },
    playSound: (sound, at, gain) => engine?.playSound(sound, at, gain),
    playUmpire: (call) => engine?.playUmpire(call),
    playCrowd: (reaction, intensity, favors) => engine?.playCrowd(reaction, intensity, favors),
    playOrgan: (piece, options) => engine?.playOrgan(piece, options) ?? 0,
    fadeOrgan: (seconds) => engine?.fadeOrgan(seconds),
    boothInput: () => engine?.booth ?? null,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelSuspend();
      engine?.dispose();
      engine = null;
      void settle(ctx?.close());
      ctx = null;
    },
  };
};
