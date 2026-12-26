import * as React from "react";

/** Somewhere keys mean something else: a field, or a dialog in front of the game. */
const TYPING = "input, select, textarea, [contenteditable='true'], dialog[open]";

/**
 * Single-key shortcuts, ignored while typing, choosing from a list, in a dialog or holding a modifier.
 * Handlers may be null when the action is unavailable.
 */
export const useShortcuts = (
  enabled: boolean,
  handlers: Record<string, (() => void) | null>,
): void => {
  const handlersRef = React.useRef(handlers);
  React.useEffect(() => {
    handlersRef.current = handlers;
  });
  React.useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.target instanceof Element && event.target.closest(TYPING)) return;
      const handler = handlersRef.current[event.key.toLowerCase()];
      if (!handler) return;
      event.preventDefault();
      handler();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
};
