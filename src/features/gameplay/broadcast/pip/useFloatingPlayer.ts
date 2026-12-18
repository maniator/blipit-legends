import * as React from "react";

import { type Destination, openDestination } from "./destination";
import { createPicture, type Picture } from "./picture";
import { FloatingGameRoute } from "./route";
import { setFloatingWindow } from "./visibility";

export interface FloatingControls {
  setPaused: (paused: boolean) => void;
  muted: boolean;
  setMuted: (muted: boolean) => void;
  decision: boolean;
}
export interface FloatingSession {
  picture: Picture;
  destination: Destination | null;
}

export function useFloatingPlayer(controls: FloatingControls, paused: boolean) {
  const { setPaused, setMuted, decision } = controls;
  const { setPinned, returnToGame, away } = React.useContext(FloatingGameRoute);
  const active = React.useRef<AbortController | null>(null);
  const [session, setSession] = React.useState<FloatingSession | null>(null);
  const [error, setError] = React.useState(false);
  const [replaying, setReplay] = React.useState(false);
  const button = React.useRef<HTMLButtonElement>(null);
  const restoringFocus = React.useRef(false);

  const close = React.useCallback(() => {
    active.current?.abort();
    active.current = null;
    setSession(null);
    setMuted(false);
  }, [setMuted]);

  const open = () => {
    if (active.current) return;
    setError(false);
    const failed = () => {
      close();
      setError(true);
    };
    const picture = createPicture(failed);
    if (!picture) return failed();
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setPinned(true);
    signal.addEventListener(
      "abort",
      () => {
        setFloatingWindow(null);
        setPinned(false);
      },
      { once: true },
    );
    window.addEventListener("pagehide", close, { once: true, signal });
    setSession({ picture, destination: null });
    const pending = openDestination(picture.canvas, { signal, close, setPaused });
    // Issue a draw after attaching the capture track, even on a paused field.
    picture.prepare();
    void pending.then((destination) => {
      if (signal.aborted) return;
      if (destination.kind === "video") setFloatingWindow("video");
      if (destination.kind === "document") setFloatingWindow(destination.window);
      setSession({ picture, destination });
    });
  };
  const restore = () => {
    if (session?.destination?.kind === "document") window.focus();
    restoringFocus.current = !(away && decision);
    if (away) returnToGame();
    close();
  };

  // The retained field is inert until the navigation back to /game commits.
  React.useLayoutEffect(() => {
    if (away || session || !restoringFocus.current) return;
    restoringFocus.current = false;
    button.current?.focus();
  }, [away, session]);

  React.useLayoutEffect(() => () => active.current?.abort(), []);
  const picture = session?.picture;
  const destination = session?.destination;
  React.useLayoutEffect(() => {
    picture?.setStatus(decision ? "DECIDE" : replaying ? "REPLAY" : paused ? "PAUSED" : "LIVE");
    if (destination?.kind === "video") destination.sync(paused || decision);
  }, [picture, destination, paused, decision, replaying]);

  return { session, button, open, close, restore, error, setReplay, away };
}
