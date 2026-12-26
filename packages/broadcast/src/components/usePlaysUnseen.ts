import * as React from "react";

/** The announcers draw breath between lines, so a short silence is not the end of the show. */
export const SIGN_OFF_MS = 2000;

/**
 * Whether radio should carry on while the page is hidden: until the announcers are done with a
 * finished game. After that there is only the crowd left, and nobody wants that in their pocket.
 */
export const usePlaysUnseen = (asRadio: boolean, silentAfterGame: boolean): boolean => {
  const [signedOff, setSignedOff] = React.useState(false);
  React.useEffect(() => {
    if (!silentAfterGame) return;
    const timer = window.setTimeout(() => setSignedOff(true), SIGN_OFF_MS);
    return () => {
      window.clearTimeout(timer);
      setSignedOff(false);
    };
  }, [silentAfterGame]);
  return asRadio && !signedOff;
};
