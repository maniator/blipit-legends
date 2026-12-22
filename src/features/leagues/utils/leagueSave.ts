/**
 * Saves made during a league game. The game's own id ties them to it. Once the league game can't
 * be played any more, such a save goes on as a copy: it gets an id of its own, so that its stats
 * don't take the place of the league game's, but still says where it came from.
 */
import { isPlayoffGame } from "@blipit/league";

import type { SaveRecord } from "@storage/types";

const LEAGUE_GAME = "sg_";
const COPY = "copy:";

export const leagueCopyId = (saveId: string, seasonGameId: string): string =>
  `${COPY}${saveId}:${seasonGameId}`;

export const isLeagueCopy = (gameInstanceId: string | undefined): boolean =>
  gameInstanceId?.startsWith(COPY) ?? false;

const isLeagueGameId = (id: string): boolean =>
  !isLeagueCopy(id) && (id.startsWith(LEAGUE_GAME) || isPlayoffGame({ id }));

/** The league game that a save was made in, or null for any other save, copies included. */
export const leagueGameIdOfSave = ({
  setup,
  stateSnapshot,
}: Pick<SaveRecord, "setup" | "stateSnapshot">): string | null => {
  const id = setup?.seasonGameId ?? stateSnapshot?.state?.gameInstanceId;
  return id !== undefined && isLeagueGameId(id) ? id : null;
};

/** Whether a save has to do with a league game, as that game or as a copy of it. */
export const isLeagueSave = (save: Pick<SaveRecord, "setup" | "stateSnapshot">): boolean =>
  leagueGameIdOfSave(save) !== null || isLeagueCopy(save.stateSnapshot?.state?.gameInstanceId);
