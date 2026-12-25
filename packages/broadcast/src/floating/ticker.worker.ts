/** Browsers slow page timers down in the background, but not timers in a worker. */
const TICK_MS = 1000 / 24;
setInterval(() => postMessage(null), TICK_MS);
