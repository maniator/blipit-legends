import * as React from "react";

import type { BackgroundPlayer } from "./backgroundPlayer";
import { createBackgroundPlayer } from "./backgroundPlayer";
import type { LockScreenText } from "./lockScreenText";

const ARTWORK = [192, 512].map((size) => ({
  src: `/images/blipit-${size}.png`,
  sizes: `${size}x${size}`,
  type: "image/png",
}));

interface Options {
  /** The game goes on while nobody can see the page. */
  playsUnseen: boolean;
  /** A floating window is open. Its play and pause button is this same one. */
  floating: boolean;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  text: LockScreenText;
}

/**
 * Keeps radio playing with the phone locked, and puts the score, play and pause wherever the
 * browser shows what is playing: a lock screen, the notifications, a floating window.
 */
export const useLockScreen = (options: Options): void => {
  const { playsUnseen, floating, paused, onPausedChange, text } = options;
  const active = playsUnseen || floating;
  const latest = React.useRef(onPausedChange);
  latest.current = onPausedChange;
  const player = React.useRef<BackgroundPlayer | null>(null);

  React.useEffect(() => {
    if (!playsUnseen) return;
    const created = createBackgroundPlayer((playing) => latest.current(!playing));
    player.current = created;
    return () => {
      player.current = null;
      created.dispose();
    };
  }, [playsUnseen]);

  React.useEffect(() => player.current?.setPlaying(!paused), [playsUnseen, paused]);

  React.useEffect(() => {
    const media = navigator.mediaSession;
    if (!active || !media) return;
    media.setActionHandler("play", () => latest.current(false));
    media.setActionHandler("pause", () => latest.current(true));
    return () => {
      media.setActionHandler("play", null);
      media.setActionHandler("pause", null);
      media.playbackState = "none";
    };
  }, [active]);

  React.useEffect(() => {
    const media = navigator.mediaSession;
    if (!active || !media) return;
    media.playbackState = paused ? "paused" : "playing";
    try {
      // Live, so without the progress bar of a ten-second song.
      media.setPositionState({ duration: Infinity });
    } catch {
      // Not a browser that knows live sound.
    }
  }, [active, paused]);

  const { title, detail } = text;
  React.useEffect(() => {
    const media = navigator.mediaSession;
    if (!active || !media || typeof MediaMetadata === "undefined") return;
    media.metadata = new MediaMetadata({
      title,
      artist: detail,
      album: "BlipIt Legends",
      artwork: ARTWORK,
    });
  }, [active, title, detail]);

  React.useEffect(() => {
    if (!active) return;
    return () => {
      if (navigator.mediaSession) navigator.mediaSession.metadata = null;
    };
  }, [active]);
};
