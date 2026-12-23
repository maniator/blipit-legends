import * as React from "react";

/** True while a media query matches, following the window as it is resized or turned. */
export const useMediaQuery = (rule: string): boolean => {
  const query = rule.replace("@media ", "");
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener?.("change", onChange);
      return () => list?.removeEventListener?.("change", onChange);
    },
    [query],
  );
  return React.useSyncExternalStore(subscribe, () => window.matchMedia?.(query)?.matches ?? false);
};
