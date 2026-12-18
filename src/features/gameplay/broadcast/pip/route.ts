import * as React from "react";

/** Route callbacks are independent of playback. Only pinning keeps the
 * existing game mounted while the user browses other parts of the app. */
export const FloatingGameRoute = React.createContext({
  setPinned: (_value: boolean) => {},
  returnToGame: () => {},
  away: false,
});
