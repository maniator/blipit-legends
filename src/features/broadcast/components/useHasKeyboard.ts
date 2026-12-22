import * as React from "react";

import { useMediaQuery } from "usehooks-ts";

/**
 * Browsers do not say whether there is a keyboard. A mouse or trackpad almost always comes with
 * one; otherwise the first key pressed outside a text field gives it away.
 */
export const useHasKeyboard = (): boolean => {
  const desktopLike = useMediaQuery("(any-hover: hover) and (any-pointer: fine)");
  const [typed, setTyped] = React.useState(false);
  React.useEffect(() => {
    if (desktopLike || typed) return;
    const notice = (event: KeyboardEvent) => {
      const field = event.target instanceof Element && event.target.closest("input, textarea");
      if (!field && event.key.length === 1) setTyped(true);
    };
    document.addEventListener("keydown", notice);
    return () => document.removeEventListener("keydown", notice);
  }, [desktopLike, typed]);
  return desktopLike || typed;
};
