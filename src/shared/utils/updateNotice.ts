/**
 * Lets a page put off the notice of a new version, so that it doesn't come up in the middle of
 * something. Holds are counted, because an old page may leave after the next one has arrived.
 */
let holds = 0;
const listeners = new Set<() => void>();

const change = (by: 1 | -1) => {
  holds += by;
  for (const notify of listeners) notify();
};

/** @returns Ends the hold. */
export const holdUpdateNotice = (): (() => void) => {
  change(1);
  return () => change(-1);
};

export const isUpdateNoticeHeld = (): boolean => holds > 0;

export const subscribeToUpdateNotice = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
