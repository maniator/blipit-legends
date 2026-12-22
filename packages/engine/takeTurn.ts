/**
 * Lets the test worker answer the runner, which gives up after a minute of silence and fails the
 * run though every test passed. Tests that play many games need it between them.
 */
export const takeTurn = (): Promise<void> => new Promise((resolve) => void setTimeout(resolve, 0));
