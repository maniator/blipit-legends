const LONG_MS = 5_000;
const ANSWER_MS = 250;
// Kept from before a test can put fake ones in their place.
const nextTick = globalThis.setImmediate;
const wait = globalThis.setTimeout;
const clock = process.hrtime.bigint;
let pausedAt = clock();

/**
 * Lets the worker answer the test runner, which gives up after a minute of silence and fails the
 * run though every test passed. Long computations need it between plays: a GitHub machine can be
 * six times slower than a laptop. A single tick is enough to send a report and too short to hear
 * the answer, so every few seconds the pause is long enough for both.
 */
export const takeTurn = (): Promise<void> =>
  new Promise((resolve) => {
    if (Number(clock() - pausedAt) / 1e6 < LONG_MS) {
      nextTick(resolve);
      return;
    }
    wait(() => {
      pausedAt = clock();
      resolve();
    }, ANSWER_MS);
  });
