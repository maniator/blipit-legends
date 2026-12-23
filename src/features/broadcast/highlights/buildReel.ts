import type { Clip } from "@feat/broadcast/director/Director";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { SavedPlayerLooks } from "@feat/broadcast/timeline/physique";
import { appLog } from "@shared/utils/logger";

import type { Highlight } from "./bestPlays";
import { pickHighlights } from "./bestPlays";

/** Seconds added before the delivery, so that a clip does not open in mid-pitch. */
const LEAD_IN = 1.2;
/** Seconds to stay after the outcome is clear: longer when there is something to enjoy. */
const STAY = { play: 1.2, strikeout: 2.5, homer: 5, end: 7 } as const;

const stayAfter = (play: Highlight): number => {
  if (play.endsGame) return STAY.end;
  if (play.kind === "pitch" && play.result === "homerun") return STAY.homer;
  if (play.kind === "pitch" && play.result === "strikeout") return STAY.strikeout;
  return STAY.play;
};

interface ReelOptions {
  fromStands?: boolean;
  /** How the players look, where that is saved. */
  saved?: SavedPlayerLooks;
}

const clipOf = (play: Highlight, options: ReelOptions): Clip => {
  const script = buildPlayScript(play, { stage: null, pacing: "realistic", ...options });
  const [from, to] = script.highlight;
  // The camera that shows the pitch; opening a moment before it would flash another picture.
  const pitchShot = script.shots.findLast(({ t }) => t <= from)?.t ?? 0;
  return {
    script,
    from: Math.max(pitchShot, from - LEAD_IN),
    to: Math.min(script.duration, to + stayAfter(play)),
    rate: 1,
    look: "live",
  };
};

/** The game's highlights, ready to play as they looked on air. A play that fails is left out. */
export const buildReel = (plays: readonly Highlight[], options: ReelOptions = {}): Clip[] =>
  pickHighlights(plays).flatMap((play) => {
    try {
      return [clipOf(play, options)];
    } catch (error) {
      appLog.error("[broadcast] building a highlight failed:", error);
      return [];
    }
  });
