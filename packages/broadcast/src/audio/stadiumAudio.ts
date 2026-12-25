import { fetchClip } from "./clips";
import type { Engine } from "./engine";
import { createEngine } from "./engine";
import type { AudioChannel, CreateStadiumAudio, StadiumAudio } from "./types";

/** How long after asking the clock to start a cue may count on it doing so. */
const STARTING_MS = 500;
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
export const createStadiumAudio: CreateStadiumAudio = ({ identity, game }) => {
  let ctx: AudioContext | null = null;
  let engine: Engine | null = null;
  let paused = false;
  let disposed = false;
  let suspending: ReturnType<typeof setTimeout> | null = null;
  let listener: Parameters<StadiumAudio["setListener"]>[0] = null;
  let excitement: number | null = null;
  let onAir = true;
  const volumes = new Map<AudioChannel, number>();
  const musicListeners = new Set<Parameters<StadiumAudio["onMusic"]>[0]>();

  let startedAt = -Infinity;

  const resume = (): Promise<void> => {
    startedAt = performance.now();
    return settle(ctx?.resume());
  };

  /**
   * The engine, if a one-shot asked for now would be heard now. While the clock is stopped,
   * cues would wait at one instant and all go off together when it restarts.
   */
  const live = (): Engine | null => {
    if (paused || !ctx) return null;
    const starting = performance.now() - startedAt < STARTING_MS;
    return ctx.state === "running" || starting ? engine : null;
  };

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
    engine = createEngine({
      ctx,
      identity,
      game,
      fetcher: fetchClip,
      onMusic: (music) => musicListeners.forEach((hear) => hear(music)),
    });
    volumes.forEach((volume, channel) => engine?.setVolume(channel, volume));
    engine.setListener(listener);
    engine.setOnAir(onAir);
    if (excitement !== null) engine.setExcitement(excitement);
    if (paused) engine.setOpen(false, 0);
  };

  return {
    unlock: async () => {
      if (disposed) return;
      if (!ctx) open();
      if (!ctx || !engine) return;
      void engine.load();
      await resume();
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
        void resume();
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
    setOnAir: (next) => {
      onAir = next;
      engine?.setOnAir(next);
    },
    setExcitement: (level) => {
      excitement = level;
      engine?.setExcitement(level);
    },
    playSound: (sound, at, gain) => live()?.playSound(sound, at, gain),
    playUmpire: (call) => live()?.playUmpire(call),
    playPlayer: (call, by, at) => live()?.playPlayer(call, by, at),
    playBench: (line) => live()?.playBench(line),
    playCrowd: (reaction, intensity, favors) => live()?.playCrowd(reaction, intensity, favors),
    playOrgan: (piece, options) => live()?.playOrgan(piece, options) ?? 0,
    playCommercial: (lines, options) => {
      const playing = live();
      if (playing) playing.playCommercial(lines, options);
      else options.onLine?.(null);
    },
    fadeOrgan: (seconds) => engine?.fadeOrgan(seconds),
    onMusic: (hear) => {
      musicListeners.add(hear);
      return () => void musicListeners.delete(hear);
    },
    boothInput: () => engine?.booth ?? null,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelSuspend();
      engine?.dispose();
      engine = null;
      musicListeners.clear();
      void settle(ctx?.close());
      ctx = null;
    },
  };
};
