import { ANNOUNCERS } from "../announcers";
import type { GameRecordings } from "../recorded/oneVoice";

/**
 * The recordings with only Walt's in them, for a booth he has to himself. The writer never picks
 * words that were not recorded, so it leaves out whole conversations, and what he says to or
 * about his partner.
 */
export const playByPlayOnly = (recordings: GameRecordings): GameRecordings => {
  const { first: partner } = ANNOUNCERS.color;
  return {
    ...recordings,
    find: (speaker, text) =>
      speaker === "color" || text.includes(partner) ? null : recordings.find(speaker, text),
  };
};
