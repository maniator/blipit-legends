import type { BoothLine, VoiceEngine, VoiceEngineKind } from "@feat/broadcast/booth/types";

import { createDeviceEngine, hasDeviceVoice } from "./deviceEngine";
import { createNeuralEngine } from "./neuralEngine";
import type { VoicePack } from "./pack";
import { createSilentEngine } from "./silentEngine";

export interface VoiceEngineOptions {
  /** Booth channel of the stadium mixer. Null until audio is unlocked. */
  output: () => AudioNode | null;
  /** Studio voices are used only when this pack is downloaded. */
  pack?: VoicePack;
  /** "auto" takes the best voice this device can run. */
  prefer?: "auto" | "device" | "silent";
  /** The booth changed voices by itself, with a sentence the settings panel can show. */
  onKindChange?: (kind: VoiceEngineKind, reason: string) => void;
}

const fallback = (): VoiceEngine =>
  hasDeviceVoice() ? createDeviceEngine() : createSilentEngine();

/**
 * One voice for the whole broadcast. If the studio voices prove unusable it moves to the device
 * voice once and stays there, rather than flickering between the two.
 */
export const createVoiceEngine = (options: VoiceEngineOptions): VoiceEngine => {
  const { output, pack, prefer = "auto", onKindChange } = options;
  let volume = 1;
  let paused = false;
  let engine: VoiceEngine;

  const demote = (reason: string) => {
    const old = engine;
    engine = fallback();
    engine.setVolume(volume);
    if (paused) engine.setPaused(true);
    onKindChange?.(engine.kind, reason);
    old?.dispose();
  };

  if (prefer === "silent") engine = createSilentEngine();
  else if (prefer === "auto" && pack?.getState().status === "ready") {
    engine = createNeuralEngine({ pack, output, onUnusable: demote });
  } else engine = fallback();

  return {
    get kind() {
      return engine.kind;
    },
    whenReady: (signal: AbortSignal) => engine.whenReady(signal),
    prepare: (line: BoothLine, signal: AbortSignal) =>
      engine.prepare(line, signal).catch(() => undefined),
    speak: (line: BoothLine, signal: AbortSignal) => engine.speak(line, signal).catch(() => false),
    setPaused(next) {
      paused = next;
      engine.setPaused(next);
    },
    setVolume(next) {
      volume = next;
      engine.setVolume(next);
    },
    dispose: () => engine.dispose(),
  };
};
