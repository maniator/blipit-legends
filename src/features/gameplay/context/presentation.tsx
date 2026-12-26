import * as React from "react";

import type { ContextValue } from "./gameStateTypes";
import { GameContext, useAuthoritativeGameContext, usePlayEvents } from "./index";
import { playLinesOf } from "./playLines";

/**
 * Lets a view that takes real time to show a play (3D Broadcast) hold back what everything
 * else on the page displays, without touching the simulation. Saving, history and season sync
 * keep reading the authoritative state; only what the viewer sees waits.
 */
export interface PresentationSource {
  subscribe(notify: () => void): () => void;
  /** Must return the same object until something changes. */
  snapshot(): {
    /** Sequence number of the last play event whose outcome has been shown. */
    revealedSeq: number;
    /** Nothing is left to show. */
    settled: boolean;
    /** Set while the teams are introduced: nothing is on its way that a change could miss. */
    pregame?: unknown;
  };
}

export interface PresentationGate {
  /** Everything simulated so far has been shown, so the next pitch may be thrown. */
  ready: boolean;
  /** The manager's changes count at once: no pitch is on the screen or on its way there. */
  open: boolean;
  /** Outcomes are settled without being acted out. */
  instant: boolean;
  /** Someone needs the game to stand still between pitches. */
  held: boolean;
  /** Keeps the next pitch from being thrown until the returned function is called. */
  hold: () => () => void;
  /** Called by the view once it can show plays, and with null when it goes away. */
  attach: (source: PresentationSource | null) => void;
}

const GateContext = React.createContext<PresentationGate | null>(null);

/** Null in Classic, where outcomes are public as soon as they are simulated. */
export const usePresentationGate = (): PresentationGate | null => React.useContext(GateContext);

const noSubscription = (): (() => void) => () => {};
const NOTHING_SHOWN = null;

export const PresentationProvider: React.FunctionComponent<{
  active: boolean;
  instant: boolean;
  children: React.ReactNode;
}> = ({ active, instant, children }) => {
  const live = useAuthoritativeGameContext();
  const events = usePlayEvents();
  const [source, attach] = React.useState<PresentationSource | null>(null);
  const shown = React.useSyncExternalStore(source?.subscribe ?? noSubscription, () =>
    source ? source.snapshot() : NOTHING_SHOWN,
  );

  const [holds, setHolds] = React.useState(0);
  const hold = React.useCallback(() => {
    let released = false;
    setHolds((count) => count + 1);
    return () => {
      if (!released) setHolds((count) => count - 1);
      released = true;
    };
  }, []);
  const held = holds > 0;

  const waiting = shown ? events.find((event) => event.seq > shown.revealedSeq) : undefined;
  const ready = shown !== null && !waiting && shown.settled;

  const open = ready || (shown !== null && !waiting && Boolean(shown.pregame));

  // Log lines have no event of their own; hold back whatever was added since the last reveal.
  const publicLog = React.useRef(live.log);
  React.useEffect(() => {
    if (!active || !waiting) publicLog.current = live.log;
  }, [active, waiting, live.log]);

  let value: ContextValue = live;
  // Older saves and new games have no lines yet, and must not show those of the live game.
  if (active && waiting)
    value = {
      ...live,
      ...waiting.before,
      plays: playLinesOf(waiting.before),
      pendingDecision: null,
      log: publicLog.current,
    };
  else if (active && !ready) value = { ...live, pendingDecision: null };

  const gate = React.useMemo(
    () => (active ? { ready, open, instant, held, hold, attach } : null),
    [active, ready, open, instant, held, hold],
  );

  return (
    <GateContext.Provider value={gate}>
      <GameContext.Provider value={value}>{children}</GameContext.Provider>
    </GateContext.Provider>
  );
};
