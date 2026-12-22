import themeUrl from "../assets/main-theme.mp3";

/** Keeps the orchestra about as loud as the simple version it replaced; its big moments are louder. */
const THEME_LEVEL = 0.6;

/** Downloads and unpacks the recorded main theme. Rejects when offline and never heard before. */
export const loadHomeTheme = async (ctx: BaseAudioContext): Promise<AudioBuffer> => {
  const response = await fetch(themeUrl);
  if (!response.ok) throw new Error(`main theme: ${response.status}`);
  return ctx.decodeAudioData(await response.arrayBuffer());
};

/** Plays the whole theme from its fanfare, over and over, until the context closes. */
export const playHomeTheme = (ctx: BaseAudioContext, out: AudioNode, theme: AudioBuffer): void => {
  const level = ctx.createGain();
  level.gain.value = THEME_LEVEL;
  level.connect(out);
  const source = ctx.createBufferSource();
  source.buffer = theme;
  source.loop = true;
  source.connect(level);
  source.start();
};
