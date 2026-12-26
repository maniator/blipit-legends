import * as React from "react";

import type { ClassicPace, OpenClassicBooth } from "@blipit/broadcast/booth/classic";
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

const paceOf = ({ speed, quick }: Pick<Options, "speed" | "quick">): ClassicPace =>
  quick || speed === 0 ? "quick" : "full";

const loadBooth = async (): Promise<OpenClassicBooth | null> => {
  const { openClassicBooth } = await import("@blipit/broadcast/booth/classic");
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
  /** Whose voice has begun to call which game. */
  const caller = React.useRef<{ game: string | null; by: "browser" | "recordings" } | null>(null);
  /** The last event that the booth has dealt with. */
  const heardUpTo = React.useRef(-1);

  React.useEffect(() => {
    const known = caller.current?.game === game ? caller.current?.by : null;
    if (!active || known === "browser") return;
    let live = true;
    let mine: OpenClassicBooth | null = null;
    // Until it is known who calls the game, nobody does, and the first pitch waits.
    setAnnouncementsSuppressed(true);
    setBoothTalking(true);
    const goWithout = () => {
      live = false;
      setBoothTalking(false);
      // The recordings had begun this game, and silence is better than another voice.
      if (known === "recordings") return;
      caller.current = { game, by: "browser" };
      setAnnouncementsSuppressed(false);
    };
    const patience = window.setTimeout(goWithout, PATIENCE_MS);
    loadBooth()
      .catch((error: unknown) => {
        appLog.warn("[announcer] the recorded announcer is not available:", error);
        return null;
      })
      .then((opened) => {
        window.clearTimeout(patience);
        if (!live) return opened?.dispose();
        if (!opened) return goWithout();
        mine = opened;
        caller.current = { game, by: "recordings" };
        const now = latest.current;
        const seq = now.events.at(-1)?.seq ?? -1;
        heardUpTo.current = seq;
        setBoothTalking(false);
        opened.setVolume(now.volume);
        opened.setPaused(now.paused);
        const { state: after } = now;
        const { inning, atBat: battingTeam } = after;
        const start = { kind: "session", seq, inning, battingTeam, before: after, after } as const;
        opened.open(start, paceOf(now));
        setBooth(opened);
      });
    return () => {
      live = false;
      window.clearTimeout(patience);
      mine?.dispose();
      setBooth(null);
      setBoothTalking(false);
      setAnnouncementsSuppressed(false);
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
    const session = fresh.findLast(({ kind }) => kind === "session");
    if (session) booth.open(session, paceOf(latest.current));
    const plays = fresh.filter(({ seq }) => !session || seq > session.seq);
    if (latest.current.speed === 0) booth.hush();
    else if (plays.length > 0) booth.call(plays, paceOf(latest.current));
  }, [booth, events]);
};
