/** Keeps the orchestra about as loud as the simple version it replaced; its big moments are louder. */
const THEME_LEVEL = 0.6;

/** Downloads and unpacks the recorded main theme. Rejects when offline and never heard before. */
export const loadHomeTheme = async (ctx: BaseAudioContext, url: string): Promise<AudioBuffer> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`main theme: ${response.status}`);
  return ctx.decodeAudioData(await response.arrayBuffer());
};

/**
 * Plays the theme from `from` seconds in, over and over, until the context closes.
 * Returns a function that says how many seconds in it is.
 */
export const playHomeTheme = (
  ctx: BaseAudioContext,
  out: AudioNode,
  theme: AudioBuffer,
  from: number,
): (() => number) => {
  const level = ctx.createGain();
  level.gain.value = THEME_LEVEL;
  level.connect(out);
  const source = ctx.createBufferSource();
  source.buffer = theme;
  source.loop = true;
  source.connect(level);
  const startedAt = ctx.currentTime;
  source.start(0, from % theme.duration);
  return () => (from + ctx.currentTime - startedAt) % theme.duration;
};
