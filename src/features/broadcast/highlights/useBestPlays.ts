import * as React from "react";

import { usePlayEvents } from "@feat/gameplay/context/index";

import type { Highlight } from "./bestPlays";
import { rememberPlays } from "./bestPlays";

/**
 * Remembers the game's best plays in either view, so switching between Classic and 3D loses
 * nothing. It knows plays the audience has not seen yet: use it only once the game is over.
 */
export const useBestPlays = (): readonly Highlight[] => {
  const events = usePlayEvents();
  const seen = React.useRef(0);
  const [plays, setPlays] = React.useState<readonly Highlight[]>([]);
  React.useEffect(() => {
    const fresh = events.filter(({ seq }) => seq > seen.current);
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].seq;
    setPlays((known) => rememberPlays(known, fresh));
  }, [events]);
  return plays;
};
