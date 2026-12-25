import * as React from "react";

import { usePlayEvents } from "@feat/gameplay/context/index";

import type { BestPlays } from "./bestPlays";
import { joinsPartway, rememberPlays } from "./bestPlays";

/**
 * Remembers the game's best plays in either view, so switching between Classic and 3D loses
 * nothing. It knows plays the audience has not seen yet: use it only once the game is over.
 */
export const useBestPlays = (): BestPlays => {
  const events = usePlayEvents();
  const seen = React.useRef(0);
  const [best, setBest] = React.useState<BestPlays>({ plays: [], partial: false });
  React.useEffect(() => {
    const fresh = events.filter(({ seq }) => seq > seen.current);
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].seq;
    setBest(({ plays, partial }) => ({
      plays: rememberPlays(plays, fresh),
      partial: joinsPartway(partial, fresh),
    }));
  }, [events]);
  return best;
};
