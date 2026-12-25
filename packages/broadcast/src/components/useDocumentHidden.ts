import * as React from "react";

const subscribe = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

/** True while the page is in a background tab or the screen is off. */
export const useDocumentHidden = (): boolean =>
  React.useSyncExternalStore(
    subscribe,
    () => document.hidden,
    () => false,
  );
