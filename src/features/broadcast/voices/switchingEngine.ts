import type { VoiceEngine } from "@feat/broadcast/booth/types";

export interface SwitchingEngine extends VoiceEngine {
  /** New lines go to `next`; a line being spoken finishes in the old voice first. */
  switchTo(next: VoiceEngine): void;
}

/** Lets the booth change voices in the middle of a game without losing its place or a word. */
export const createSwitchingEngine = (first: VoiceEngine): SwitchingEngine => {
  const speaking = new Map<VoiceEngine, number>();
  const retired = new Set<VoiceEngine>();
  let current = first;
  let paused = false;

  const retire = (engine: VoiceEngine) => {
    if (speaking.get(engine)) return;
    retired.delete(engine);
    speaking.delete(engine);
    engine.dispose();
  };

  return {
    get kind() {
      return current.kind;
    },
    whenReady: (signal) => current.whenReady(signal),
    prepare: (line, signal) => current.prepare(line, signal),
    async speak(line, signal) {
      const engine = current;
      speaking.set(engine, (speaking.get(engine) ?? 0) + 1);
      try {
        return await engine.speak(line, signal);
      } finally {
        speaking.set(engine, (speaking.get(engine) ?? 1) - 1);
        if (retired.has(engine)) retire(engine);
      }
    },
    setPaused(next) {
      paused = next;
      current.setPaused(next);
      retired.forEach((engine) => engine.setPaused(next));
    },
    setVolume: (volume) => current.setVolume(volume),
    dispose() {
      current.dispose();
      retired.forEach((engine) => engine.dispose());
      retired.clear();
    },
    switchTo(next) {
      const old = current;
      current = next;
      next.setPaused(paused);
      retired.add(old);
      retire(old);
    },
  };
};
