import type { CommentaryStyle } from "@feat/broadcast/booth/types";

import type { ClipLibrary } from "./library";

/** The recordings as one game uses them: its announcers have the same voices from start to end. */
export interface GameRecordings extends ClipLibrary {
  /** The lines now being written will come from recordings. */
  due(): boolean;
  /** Another voice has been heard, so it is that one until the game is over. */
  settleForAnother(): void;
  settled(): boolean;
}

export const forOneGame = (library: ClipLibrary): GameRecordings => {
  let another = false;
  let latest: CommentaryStyle | undefined;
  const covers = (style?: CommentaryStyle) => {
    latest = style ?? latest;
    return !another && library.covers(style);
  };
  return {
    ...library,
    covers,
    due: () => latest !== undefined && covers(latest),
    settleForAnother: () => void (another = true),
    settled: () => another,
  };
};
