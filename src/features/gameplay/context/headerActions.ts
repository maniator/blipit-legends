import * as React from "react";

type Register = React.Dispatch<React.SetStateAction<(() => void) | null>>;

/** Keep each dialog in its own game context, even when its trigger is in the global bar. */
export const GameHeaderActions = React.createContext<{ saves: Register; help: Register } | null>(
  null,
);
export const HeaderPanelOpen = React.createContext(false);

export function useHeaderAction(name: "saves" | "help", open: () => void) {
  const register = React.useContext(GameHeaderActions)?.[name];
  const latest = React.useRef(open);
  React.useLayoutEffect(() => {
    latest.current = open;
  });
  React.useLayoutEffect(() => {
    if (!register) return;
    register(() => () => latest.current());
    return () => register(null);
  }, [register]);
  return !!register;
}
