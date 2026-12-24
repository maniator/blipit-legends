import type { PlayScript } from "@feat/broadcast/timeline/playScript";

import type { ClipName } from "./clips";
import { indexFrom } from "./variety";

const SONGS: readonly ClipName[] = ["walkup_rock", "walkup_hiphop", "walkup_salsa", "walkup_blues"];
/** Which song each place in the batting order has, so that no song returns within three. */
const BY_PLACE = [0, 1, 2, 0, 3, 1, 0, 2, 3];

/** The hitter's own song, the same every time up. Parks hand them out differently. */
export const walkUpSong = (park: string, place: number): ClipName => {
  const first = indexFrom(`${park}|walk-ups`, SONGS.length);
  return SONGS[(first + BY_PLACE[place % BY_PLACE.length]) % SONGS.length];
};

/**
 * Place in the order of the hitter who walks up during this play, or null when nobody does. Only
 * the home side gets songs, and whoever leads off comes up to the music of the break.
 */
export const walkingUp = ({ event, cues }: Pick<PlayScript, "event" | "cues">): number | null => {
  const { atBat, batterIndex } = event.before;
  const arrives = cues.some((cue) => cue.kind === "booth" && cue.beat === "matchup");
  return atBat === 1 && arrives ? batterIndex[1] : null;
};
