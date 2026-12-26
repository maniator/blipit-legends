import * as React from "react";

const CHANGES = ["visibilitychange", "enterpictureinpicture", "leavepictureinpicture"];

const subscribe = (onChange: () => void) => {
  for (const change of CHANGES) document.addEventListener(change, onChange);
  return () => {
    for (const change of CHANGES) document.removeEventListener(change, onChange);
  };
};
const outOfView = () => document.hidden && !document.pictureInPictureElement;
/** Nobody can see the game at this moment. For pausing it, use `useAway`, which waits a little. */
export const useOutOfView = (): boolean => React.useSyncExternalStore(subscribe, outOfView);

/**
 * A browser that opens Picture-in-Picture by itself does so just after the page is hidden, and
 * only while there is sound. Closing the window to return hides the game for a moment, too.
 */
export const AWAY_AFTER_MS = 1000;

/** Nobody can see the game: its page is hidden and no Picture-in-Picture window shows it. */
export const useAway = (): boolean => {
  const unseen = useOutOfView();
  const [settled, setSettled] = React.useState(false);
  React.useEffect(() => {
    if (!unseen) return;
    const timer = window.setTimeout(() => setSettled(true), AWAY_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setSettled(false);
    };
  }, [unseen]);
  return unseen && settled;
};
