import type { VoiceEngine } from "@feat/broadcast/booth/types";

import { estimateSeconds } from "../writer/words";
import { createPausableTimers } from "./pausable";

/** No sound at all, but the same timing, so captions still read at a natural pace. */
export const createSilentEngine = (): VoiceEngine => {
  const timers = createPausableTimers();
  return {
    kind: "silent",
    whenReady: async () => undefined,
    prepare: async () => undefined,
    async speak(line, signal) {
      await timers.wait(estimateSeconds(line.text) * 1000, signal);
      return !signal.aborted;
    },
    setPaused: timers.setPaused,
    setVolume: () => undefined,
    dispose: timers.dispose,
  };
};
