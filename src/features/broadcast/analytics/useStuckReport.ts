import * as React from "react";

import type { DirectorSnapshot } from "@feat/broadcast/director/Director";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { track } from "./events";

const CHECK_SECONDS = 5;
/** Everything has been shown, so the next pitch should follow within moments. */
const GAME_LIMIT = 30;
/** Longer than any single scene, the seventh-inning stretch included. */
const PICTURE_LIMIT = 240;

interface Options {
  show: DirectorSnapshot;
  last: PlayEvent | undefined;
  /** False while there is only an empty park to look at. */
  started: boolean;
  /** The picture is still being shown when the page itself is hidden. */
  popOut: boolean;
  /** Somebody is meant to act first: the game is paused, over, held or awaiting a decision. */
  waitingForSomeone: boolean;
}

/** Reports a game that stopped by itself, once per play. */
export const useStuckReport = (options: Options): void => {
  const { show, last, started, popOut, waitingForSomeone } = options;
  const { settled, revealedSeq, replaying } = show;
  const latest = React.useRef(last);
  latest.current = last;
  const reported = React.useRef<number | undefined>(-1);
  const seq = last?.seq;
  const watching = started && !waitingForSomeone && !replaying;
  // The welcome comes before the first pitch and takes its time.
  const opening = !last || last.kind === "session";
  const limit = settled && !opening ? GAME_LIMIT : PICTURE_LIMIT;
  React.useEffect(() => {
    if (!watching || reported.current === seq) return;
    let seconds = 0;
    const timer = window.setInterval(() => {
      if (document.hidden && !popOut) return;
      seconds += CHECK_SECONDS;
      if (seconds < limit) return;
      window.clearInterval(timer);
      const event = latest.current;
      reported.current = seq;
      const over = !!event && "endsHalf" in event && event.endsHalf;
      track("broadcast_stuck", {
        waiting_for: settled ? "game" : "picture",
        stage: over ? "between_innings" : "mid_inning",
      });
    }, CHECK_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [watching, settled, seq, revealedSeq, limit, popOut]);
};
