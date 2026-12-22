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
  /** Somebody is meant to act first: the game is paused, over, held or awaiting a decision. */
  waitingForSomeone: boolean;
}

/** Reports a game that stopped by itself, once per play. */
export const useStuckReport = ({ show, last, waitingForSomeone }: Options): void => {
  const { settled, revealedSeq, replaying } = show;
  const latest = React.useRef(last);
  latest.current = last;
  const reported = React.useRef(-1);
  const seq = last?.seq;
  // Before the first play there may be no game yet, only an empty park.
  const watching = !waitingForSomeone && !replaying && !!last && last.kind !== "session";
  React.useEffect(() => {
    if (!watching || reported.current === seq) return;
    let seconds = 0;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      seconds += CHECK_SECONDS;
      if (seconds < (settled ? GAME_LIMIT : PICTURE_LIMIT)) return;
      window.clearInterval(timer);
      const event = latest.current;
      reported.current = seq ?? -1;
      const over = !!event && "endsHalf" in event && event.endsHalf;
      track("broadcast_stuck", {
        waiting_for: settled ? "game" : "picture",
        stage: over ? "between_innings" : "mid_inning",
      });
    }, CHECK_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [watching, settled, seq, revealedSeq]);
};
