import { type AudioGraph, openAudioGraph, type Source, start, stop, updateMix } from "./mixer";
import { SoundBank } from "./soundBank";
import {
  type BroadcastAudio,
  type BroadcastAudioOptions,
  type BroadcastCue,
  type CueOptions,
  EFFECTS,
  type MixVolumes,
  normalizeVolumes,
  REACTIONS,
  type Sound,
} from "./types";

export type {
  BroadcastAudio,
  BroadcastAudioOptions,
  BroadcastCue,
  BroadcastVolumes,
  CueOptions,
} from "./types";

/** Opt-in, independent Web Audio mixer. Neither the audio nor the commentary service
 * may control simulation outcomes. A muted viewer creates no context or network requests. */
export function createBroadcastAudio(options: BroadcastAudioOptions = {}): BroadcastAudio {
  let graph: AudioGraph | null = null;
  let bank: SoundBank | null = null;
  let volumes: MixVolumes = { crowd: 0, ambience: 0, effects: 0 };
  let paused = false;
  let disposed = false;
  let suspending = false;
  let crowd: Source | null = null;
  let ambience: Source | null = null;
  let effect: Source | null = null;
  let effectKind: BroadcastCue | null = null;
  let reaction: Source | null = null;
  let mixTimer: ReturnType<typeof setInterval> | undefined;

  const active = (): boolean => !disposed && !paused && !document.hidden;
  const enabled = (): boolean => Boolean(volumes.crowd || volumes.ambience || volumes.effects);
  const running = (): boolean => active() && !suspending && graph?.context.state === "running";

  function mix() {
    if (graph && active()) updateMix(graph, volumes, options.isCommentaryPending?.() ?? false);
  }

  function stopAll() {
    stop(crowd);
    stop(ambience);
    stop(effect);
    stop(reaction);
    crowd = ambience = effect = reaction = null;
    effectKind = null;
    if (mixTimer !== undefined) {
      clearInterval(mixTimer);
      mixTimer = undefined;
    }
  }

  function playLoops() {
    if (!graph || !bank || !running()) return;
    const crowdBuffer = bank.get("crowd");
    const ambienceBuffer = bank.get("stadium");
    if (volumes.crowd && !crowd && crowdBuffer) {
      crowd = start(graph.context, crowdBuffer, { gain: graph.crowdGain, loop: true });
    }
    if (volumes.ambience && !ambience && ambienceBuffer) {
      ambience = start(graph.context, ambienceBuffer, { gain: graph.ambienceGain, loop: true });
    }
  }

  function load(sound: Sound) {
    bank?.load(sound, playLoops);
  }

  function sync() {
    if (disposed) return;
    if (!active() || !enabled()) {
      stopAll();
      if (graph?.context.state === "running" && !suspending) {
        suspending = true;
        void graph.context
          .suspend()
          .catch(() => {})
          .finally(() => {
            suspending = false;
            if (active() && enabled()) sync();
          });
      }
      return;
    }
    graph ??= openAudioGraph();
    if (!graph) return;
    bank ??= new SoundBank(graph.context);
    mix();
    mixTimer ??= setInterval(mix, 160);
    if (volumes.crowd) {
      load("crowd");
      REACTIONS.forEach(load);
    } else {
      stop(crowd);
      stop(reaction);
      crowd = reaction = null;
    }
    if (volumes.ambience) load("stadium");
    else {
      stop(ambience);
      ambience = null;
    }
    if (volumes.effects) EFFECTS.forEach(load);
    else {
      stop(effect);
      effect = null;
      effectKind = null;
    }
    playLoops();
    // Retried by pointer/keyboard gestures if autoplay policy blocks resume.
    if (graph.context.state !== "running" && !suspending) {
      void graph.context
        .resume()
        .then(() => {
          if (active() && enabled()) playLoops();
          else sync();
        })
        .catch(() => {});
    }
  }

  document.addEventListener("visibilitychange", sync);
  document.addEventListener("pointerdown", sync, { passive: true });
  document.addEventListener("keydown", sync);

  return {
    setVolumes(next) {
      volumes = normalizeVolumes(next);
      sync();
    },
    setPaused(next) {
      paused = next;
      sync();
    },
    clearCues() {
      stop(effect);
      stop(reaction);
      effect = reaction = null;
      effectKind = null;
    },
    cue(sound, cueOptions: CueOptions = {}) {
      const buffer = bank?.get(sound);
      if (!running() || !graph || !buffer) return;
      if (REACTIONS.includes(sound)) {
        if (!volumes.crowd) return;
        stop(reaction);
        reaction = start(graph.context, buffer, { ...cueOptions, gain: graph.reactionGain });
      } else {
        if (!volumes.effects) return;
        // Low-priority footsteps should not cut off bat-to-ball or glove impacts.
        if (
          sound === "run" &&
          effect &&
          !effect.ended &&
          (effectKind === "bat" || effectKind === "glove")
        )
          return;
        stop(effect);
        effectKind = sound;
        effect = start(graph.context, buffer, { ...cueOptions, gain: graph.effectsGain });
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("pointerdown", sync);
      document.removeEventListener("keydown", sync);
      stopAll();
      bank?.dispose();
      bank = null;
      if (graph) void graph.context.close().catch(() => {});
      graph = null;
    },
  };
}
