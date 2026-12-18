import * as React from "react";

import { useLocalStorage } from "usehooks-ts";

import { type ViewMode, viewMode } from "./preferences";

/** One session-owned selection shared by the view and the game scheduler. */
export function useFieldViewMode() {
  const [storedMode, setStoredMode] = useLocalStorage<unknown>("fieldViewMode", "classic");
  const [mode, setSessionMode] = React.useState(() => viewMode(storedMode));
  const setMode = React.useCallback(
    (next: ViewMode) => {
      // Fallback must work even when the persistence quota is exhausted.
      setSessionMode(next);
      setStoredMode(next);
    },
    [setStoredMode],
  );
  return { mode, setMode };
}
