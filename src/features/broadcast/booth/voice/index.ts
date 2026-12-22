import type { BoothLine, VoiceEngine, VoiceEngineKind } from "@feat/broadcast/booth/types";

import { createDeviceEngine, hasDeviceVoice } from "./deviceEngine";
import { createNeuralEngine, TOO_SLOW } from "./neuralEngine";
import type { VoicePack } from "./pack";
import { createSilentEngine } from "./silentEngine";
import { isSlowDevice, rememberSlowDevice } from "./slowDevice";

export interface VoiceEngineOptions {
  /** Booth channel of the stadium mixer. Null until audio is unlocked. */
  output: () => AudioNode | null;
  /** Studio voices are used only when this pack is downloaded. */
  pack?: VoicePack;
  /** "auto" takes the best voice this device can run. */
  prefer?: "auto" | "device" | "silent";
  /** The booth changed voices by itself, with a sentence the settings panel can show. */
  onKindChange?: (kind: VoiceEngineKind, reason: string) => void;
  /** Runs `takeOver` at a moment when a change of voice does not cut a play in two. */
  betweenPlays?: (takeOver: () => void) => void;
}

const fallback = (): VoiceEngine =>
  hasDeviceVoice() ? createDeviceEngine() : createSilentEngine();

/**
 * The device's own voice starts every broadcast, because it can speak at once. Studio voices are
 * timed behind it and take over, once, only on a device that keeps up; one that cannot stays on
 * its own voice. Either way there is always somebody talking.
 */
export const createVoiceEngine = (options: VoiceEngineOptions): VoiceEngine => {
  const { output, pack, prefer = "auto", onKindChange, betweenPlays = (go) => go() } = options;
  let studio: VoiceEngine | null = null;
  const backup = prefer === "silent" ? createSilentEngine() : fallback();
  // With no other voice there is nothing to lose by using the studio voices from the start.
  let onStudio = false;
  const current = () => (onStudio && studio ? studio : backup);

  const demote = (reason: string, hopeless = false) => {
    if (!studio) return;
    const old = studio;
    studio = null;
    onStudio = false;
    if (hopeless) rememberSlowDevice();
    onKindChange?.(backup.kind, reason);
    old.dispose();
  };

  if (prefer === "auto" && pack?.getState().status === "ready") {
    if (isSlowDevice()) {
      queueMicrotask(() => onKindChange?.(backup.kind, TOO_SLOW));
    } else {
      onStudio = backup.kind === "silent";
      studio = createNeuralEngine({
        pack,
        output,
        onUnusable: demote,
        onProven: () =>
          betweenPlays(() => {
            if (onStudio || !studio) return;
            onStudio = true;
            onKindChange?.("neural", "");
          }),
      });
    }
  }

  return {
    get kind() {
      return current().kind;
    },
    whenReady: (signal: AbortSignal) => current().whenReady(signal),
    prepare(line: BoothLine, signal: AbortSignal) {
      // Before it is in use, this puts the studio voice to the test. Nobody waits for the result.
      const trial = studio?.prepare(line, signal).catch(() => undefined);
      return onStudio && trial ? trial : backup.prepare(line, signal).catch(() => undefined);
    },
    speak: (line: BoothLine, signal: AbortSignal) =>
      current()
        .speak(line, signal)
        .catch(() => false),
    setPaused(next) {
      backup.setPaused(next);
      studio?.setPaused(next);
    },
    setVolume(next) {
      backup.setVolume(next);
      // Studio voices run through the mixer, which already applies the volume.
      studio?.setVolume(Math.sign(next));
    },
    dispose() {
      studio?.dispose();
      studio = null;
      backup.dispose();
    },
  };
};
