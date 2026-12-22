/** Lets the home screen's music wait for the intro, so that the two never play at once. */
let introPlaying = false;
const waiting = new Set<() => void>();

export const setIntroPlaying = (playing: boolean): void => {
  introPlaying = playing;
  if (playing) return;
  const callbacks = [...waiting];
  waiting.clear();
  for (const callback of callbacks) callback();
};

/** Runs `callback` now, or once the intro is over. Returns a function that calls it off. */
export const afterStudioIntro = (callback: () => void): (() => void) => {
  if (!introPlaying) {
    callback();
    return () => {};
  }
  waiting.add(callback);
  return () => void waiting.delete(callback);
};
