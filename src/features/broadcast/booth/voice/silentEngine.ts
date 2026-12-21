import type { VoiceEngine } from "@feat/broadcast/booth/types";

import { estimateSeconds } from "../writer/words";
import { createPausableTimers } from "./pausable";

/** No sound at all, but the same timing, so captions still read at a natural pace. */
export const createSilentEngine = (): VoiceEngine => {
  const timers = createPausableTimers();
  return {
    kind: "silent",
    prepare: async () => undefined,
    speak: (line, signal) => timers.wait(estimateSeconds(line.text) * 1000, signal),
    setPaused: timers.setPaused,
    setVolume: () => undefined,
    dispose: timers.dispose,
  };
};
