/** Timeouts that stop counting while the broadcast is paused. */
export interface PausableTimers {
  /** Resolves after `ms` of unpaused time, or at once when aborted. */
  wait(ms: number, signal: AbortSignal): Promise<void>;
  setPaused(paused: boolean): void;
  dispose(): void;
}

const POLL_MS = 100;

/** Resolves when `ready` turns true or the wait is abandoned. */
export const until = (ready: () => boolean, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted || ready()) return resolve();
    const finish = () => {
      clearInterval(poll);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const poll = setInterval(() => ready() && finish(), POLL_MS);
    signal.addEventListener("abort", finish, { once: true });
  });

export const createPausableTimers = (): PausableTimers => {
  const active = new Set<{ pause: () => void; resume: () => void; finish: () => void }>();
  let paused = false;

  return {
    wait: (ms, signal) =>
      new Promise((resolve) => {
        if (signal.aborted || ms <= 0) return resolve();
        let left = ms;
        let since = 0;
        let handle: ReturnType<typeof setTimeout> | undefined;
        const entry = {
          pause() {
            clearTimeout(handle);
            left -= performance.now() - since;
          },
          resume() {
            since = performance.now();
            handle = setTimeout(entry.finish, Math.max(0, left));
          },
          finish() {
            clearTimeout(handle);
            active.delete(entry);
            signal.removeEventListener("abort", entry.finish);
            resolve();
          },
        };
        active.add(entry);
        signal.addEventListener("abort", entry.finish, { once: true });
        if (!paused) entry.resume();
      }),
    setPaused(next) {
      if (next === paused) return;
      paused = next;
      active.forEach((entry) => (next ? entry.pause() : entry.resume()));
    },
    dispose: () => active.forEach((entry) => entry.finish()),
  };
};
