import * as React from "react";

import type { EyesControls } from "../props";

/** Long enough to read it twice and press the button. */
export const EXPLAINED_MS = 7000;
/** Then not again for a while, or every drag would bring it back over the picture. */
export const QUIET_MS = 20_000;

/**
 * Whether to say now why the view does not turn: the viewer has just tried to. It leaves by itself,
 * but never from under somebody who is on its button.
 */
export const useExplained = (
  onAttempt: EyesControls["onAttempt"],
  bar: React.RefObject<HTMLElement | null>,
): boolean => {
  const [explained, setExplained] = React.useState(false);
  React.useEffect(() => {
    let timer = 0;
    let busy = false;
    const leave = () => {
      if (bar.current?.contains(document.activeElement)) {
        timer = window.setTimeout(leave, EXPLAINED_MS);
        return;
      }
      setExplained(false);
      timer = window.setTimeout(() => (busy = false), QUIET_MS);
    };
    const stop = onAttempt(() => {
      if (busy) return;
      busy = true;
      setExplained(true);
      timer = window.setTimeout(leave, EXPLAINED_MS);
    });
    return () => {
      stop();
      window.clearTimeout(timer);
      setExplained(false);
    };
  }, [onAttempt, bar]);
  return explained;
};
