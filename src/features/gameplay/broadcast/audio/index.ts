import { broadcastHidden, onBroadcastVisibility } from "@feat/gameplay/broadcast/pip/visibility";

import { type AudioGraph, openAudioGraph, type Source, start, stop, updateMix } from "./mixer";
import { BallparkOrgan } from "./organ";
import { SoundBank } from "./soundBank";
import {
  type BroadcastAudio,
  type BroadcastAudioOptions,
  type BroadcastCue,
  CALLS,
  type CueOptions,
  EFFECTS,
  FIELD,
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
  let volumes: MixVolumes = { crowd: 0, ambience: 0, effects: 0, music: 0 };
  let paused = false;
  let disposed = false;
  let suspending = false;
  let crowd: Source | null = null;
  let ambience: Source | null = null;
  let effect: Source | null = null;
  let effectKind: BroadcastCue | null = null;
  let field: Source | null = null;
  let umpire: Source | null = null;
  let reaction: Source | null = null;
  let mixTimer: ReturnType<typeof setInterval> | undefined;
  let finishUntil = 0;
  const organ = new BallparkOrgan();

  const active = (): boolean => !disposed && !paused && !broadcastHidden();
  const enabled = (): boolean =>
    Boolean(volumes.crowd || volumes.ambience || volumes.effects || volumes.music);
  const running = (): boolean => active() && !suspending && graph?.context.state === "running";

  function mix() {
    if (paused && finishUntil) {
      sync();
      return;
    }
    if (graph && active())
      updateMix(graph, volumes, {
        speech: options.isCommentaryPending?.() ?? false,
        fieldCall: Boolean((field && !field.ended) || (umpire && !umpire.ended)),
      });
  }

  function clearCues() {
    organ.silence();
    finishUntil = 0;
    stop(effect);
    stop(reaction);
    stop(field);
    stop(umpire);
    effect = reaction = field = umpire = null;
    effectKind = null;
  }

  function stopLoops() {
    stop(crowd);
    stop(ambience);
    crowd = ambience = null;
  }

  function stopAll() {
    stopLoops();
    clearCues();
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
    // A manual pitch returns to Pause on the same frame that can start a
    // scoring cue. Keep only already-playing sources. The existing mix tick
    // suspends on their last end event, with a bound for lost end events.
    if (
      paused &&
      !broadcastHidden() &&
      finishUntil > performance.now() &&
      (organ.active || [effect, reaction, field, umpire].some((source) => source && !source.ended))
    ) {
      stopLoops();
      return;
    }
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
    bank ??= new SoundBank(graph.context, sync);
    mix();
    mixTimer ??= setInterval(mix, 160);
    if (volumes.crowd) {
      load("crowd");
      REACTIONS.forEach(load);
    } else {
      stop(crowd);
      stop(reaction);
      organ.muteAudience();
      crowd = reaction = null;
    }
    if (!volumes.music) organ.silence();
    if (volumes.ambience) {
      load("stadium");
      FIELD.forEach(load);
    } else {
      stop(ambience);
      stop(field);
      field = ambience = null;
    }
    if (volumes.effects) {
      EFFECTS.forEach(load);
      CALLS.forEach(load);
    } else {
      stop(effect);
      stop(umpire);
      umpire = effect = null;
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

  window.addEventListener("online", sync);
  const unsubscribeVisibility = onBroadcastVisibility(sync);
  document.addEventListener("pointerdown", sync, { passive: true });
  document.addEventListener("keydown", sync);

  return {
    setVolumes(next) {
      finishUntil = 0;
      volumes = normalizeVolumes(next);
      sync();
    },
    setPaused(next, policy) {
      // The longest non-looping sample (cheer) is 7.5 s.
      finishUntil = next && policy?.finishCues ? performance.now() + 8000 : 0;
      paused = next;
      sync();
    },
    clearCues() {
      clearCues();
      if (paused) sync();
    },
    music(cue) {
      if (!cue || !running() || !graph || !volumes.music) {
        organ.silence();
        return 0;
      }
      const audience = volumes.crowd
        ? { applause: bank?.get("applause"), cheer: bank?.get("cheer") }
        : undefined;
      return organ.follow(graph, { cue, crowd: audience });
    },
    audience() {
      return graph && running() ? organ.audience(graph) : undefined;
    },
    cue(sound, cueOptions: CueOptions = {}) {
      const buffer = bank?.get(sound);
      if (!running() || !graph || !buffer) return;
      if (FIELD.includes(sound)) {
        if (!volumes.ambience || options.isCommentaryPending?.()) return;
        stop(field);
        field = start(graph.context, buffer, { gain: graph.ambienceGain });
        mix();
      } else if (CALLS.includes(sound)) {
        if (!volumes.effects || (field && !field.ended) || options.isCommentaryPending?.()) return;
        stop(umpire);
        umpire = start(graph.context, buffer, { gain: graph.effectsGain, strength: 0.28 });
        mix();
      } else if (REACTIONS.includes(sound)) {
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
          (effectKind === "bat" || effectKind === "glove" || effectKind === "backstop")
        )
          return;
        stop(effect);
        effectKind = sound;
        // The v1 recordings include room tone before the first impact at
        // 228 ms (glove) and 54 ms (bat). Preserve 4 ms of the attack.
        const offset = sound === "glove" ? 0.224 : sound === "bat" ? 0.05 : 0;
        effect = start(graph.context, buffer, { ...cueOptions, offset, gain: graph.effectsGain });
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      window.removeEventListener("online", sync);
      unsubscribeVisibility();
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
