import type { Clip } from "@feat/broadcast/director/Director";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";

import type { Highlight } from "./bestPlays";
import { pickHighlights } from "./bestPlays";

/** Seconds added before the delivery, so that a clip does not open in mid-pitch. */
const LEAD_IN = 1.2;
/** Seconds to stay after the outcome is clear: longer when there is something to enjoy. */
const STAY = { play: 1.2, homer: 5, end: 7 } as const;

const clipOf = (play: Highlight): Clip => {
  const script = buildPlayScript(play, { stage: null, pacing: "realistic" });
  const [from, to] = script.highlight;
  const homer = play.kind === "pitch" && play.result === "homerun";
  const stay = play.endsGame ? STAY.end : homer ? STAY.homer : STAY.play;
  return {
    script,
    from: Math.max(0, from - LEAD_IN),
    to: Math.min(script.duration, to + stay),
    rate: 1,
    look: "live",
  };
};

/** The game's highlights, ready to play as they looked on air. */
export const buildReel = (plays: readonly Highlight[]): Clip[] => pickHighlights(plays).map(clipOf);
