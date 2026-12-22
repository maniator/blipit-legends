import * as React from "react";

import type { OpenClassicBooth } from "@feat/broadcast/booth/classic";
import type { State } from "@feat/gameplay/context/index";
import { usePlayEvents } from "@feat/gameplay/context/index";
import { setAnnouncementsSuppressed, setBoothTalking } from "@feat/gameplay/utils/announce";
import { appLog } from "@shared/utils/logger";

interface Options {
  /** The Classic view is showing a game and its announcer is not turned off. */
  active: boolean;
  state: State;
  volume: number;
  /** Milliseconds between pitches; 0 is Instant, when nobody could follow the words. */
  speed: number;
  quick: boolean;
  paused: boolean;
}

/** Longest the first pitch waits to find out who calls the game. */
const PATIENCE_MS = 6000;

const openInTime = async (): Promise<OpenClassicBooth | null> => {
  const { openClassicBooth } = await import("@feat/broadcast/booth/classic");
  return openClassicBooth(setBoothTalking);
};

/**
 * Has the recorded announcer call the Classic view. One voice calls a whole game: if there are no
 * recordings when it begins, the browser's own voice does it, and the two are never mixed.
 * Nothing is fetched while the announcer is turned off.
 */
export const useClassicBooth = (options: Options): void => {
  const { active, state, volume, speed, quick, paused } = options;
  const events = usePlayEvents();
  const latest = React.useRef({ ...options, events });
  latest.current = { ...options, events };

  const game = state.gameInstanceId ?? null;
  const [booth, setBooth] = React.useState<OpenClassicBooth | null>(null);
  /** The game that the browser's own voice has begun to call. */
  const byBrowser = React.useRef<{ game: string | null } | null>(null);
  /** The last event that the booth has dealt with. */
  const heardUpTo = React.useRef(-1);

  React.useEffect(() => {
    if (!active || (byBrowser.current && byBrowser.current.game === game)) return;
    let live = true;
    let mine: OpenClassicBooth | null = null;
    // Until it is known who calls the game, nobody does, and the first pitch waits.
    setAnnouncementsSuppressed(true);
    setBoothTalking(true);
    const leaveItToTheBrowser = () => {
      live = false;
      byBrowser.current = { game };
      setAnnouncementsSuppressed(false);
      setBoothTalking(false);
    };
    const patience = window.setTimeout(leaveItToTheBrowser, PATIENCE_MS);
    openInTime()
      .catch((error: unknown) => {
        appLog.warn("[announcer] the recorded announcer is not available:", error);
        return null;
      })
      .then((opened) => {
        window.clearTimeout(patience);
        if (!live) return opened?.dispose();
        if (!opened) return leaveItToTheBrowser();
        mine = opened;
        const now = latest.current;
        const seq = now.events.at(-1)?.seq ?? -1;
        heardUpTo.current = seq;
        setBoothTalking(false);
        opened.setVolume(now.volume);
        opened.setPaused(now.paused);
        const { state: after } = now;
        const { inning, atBat: battingTeam } = after;
        opened.open({ kind: "session", seq, inning, battingTeam, before: after, after });
        setBooth(opened);
      });
    return () => {
      const settled = byBrowser.current?.game === game && !live;
      live = false;
      window.clearTimeout(patience);
      mine?.dispose();
      setBooth(null);
      if (!settled) {
        setBoothTalking(false);
        setAnnouncementsSuppressed(false);
      }
    };
  }, [active, game]);

  React.useEffect(() => booth?.setVolume(volume), [booth, volume]);
  React.useEffect(() => booth?.setPaused(paused), [booth, paused]);
  React.useEffect(() => {
    // Nobody who asks for more speed wants to hear out a long sentence first.
    if (speed === 0 || quick) booth?.hush();
  }, [booth, speed, quick]);

  React.useEffect(() => {
    if (!booth) return;
    const fresh = events.filter(({ seq }) => seq > heardUpTo.current);
    if (fresh.length === 0) return;
    heardUpTo.current = fresh[fresh.length - 1].seq;
    const { speed: pace, quick: hurry } = latest.current;
    const session = fresh.findLast(({ kind }) => kind === "session");
    if (session) booth.open(session);
    const plays = fresh.filter(({ seq }) => !session || seq > session.seq);
    if (pace === 0) booth.hush();
    else if (plays.length > 0) booth.call(plays, hurry ? "quick" : "full");
  }, [booth, events]);
};
