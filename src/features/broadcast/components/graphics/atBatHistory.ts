import type { PlayEvent } from "@feat/gameplay/context/index";

import { RESULT_TEXT } from "./playText";

interface AtBat {
  seq: number;
  batterId: string;
  text: string;
}

/**
 * Completed plate appearances seen in this session. The save format does not record how each
 * out was made, so after a restore this starts empty rather than guessing.
 */
export interface AtBatHistory {
  lastSeq: number;
  atBats: AtBat[];
}

export const EMPTY_HISTORY: AtBatHistory = { lastSeq: 0, atBats: [] };

/** Folds newly arrived events in. A gap or a new session discards what came before. */
export const extendHistory = (history: AtBatHistory, events: PlayEvent[]): AtBatHistory => {
  const fresh = events.filter((event) => event.seq > history.lastSeq);
  if (fresh.length === 0) return history;
  const gap = history.lastSeq > 0 && fresh[0].seq !== history.lastSeq + 1;
  let atBats = gap ? [] : [...history.atBats];
  for (const event of fresh) {
    if (event.kind === "session") atBats = [];
    if (event.kind === "pitch" && event.result) {
      atBats.push({ seq: event.seq, batterId: event.batterId, text: RESULT_TEXT[event.result] });
    }
  }
  return { lastSeq: fresh[fresh.length - 1].seq, atBats };
};

/** The batter's latest result among plays the audience has already seen. */
export const lastResult = (
  history: AtBatHistory,
  batterId: string,
  shownSeq: number,
): string | undefined =>
  history.atBats.filter((atBat) => atBat.batterId === batterId && atBat.seq <= shownSeq).at(-1)
    ?.text;
