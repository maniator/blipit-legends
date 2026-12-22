/**
 * Lets the worker answer the test runner, which gives up after a minute of silence and fails the
 * run though every test passed. Long computations need it between plays: a GitHub machine can be
 * six times slower than a laptop.
 */
export const takeTurn = (): Promise<void> =>
  new Promise((resolve) => void globalThis.setImmediate(resolve));
