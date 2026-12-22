import { isNewEngineOn } from "@feat/gameplay/engineAdapter/switch";
import {
  keptSeasonGameIds,
  readSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";

import { getDb } from "@storage/db";

/** Moves the unfinished games of the old engine to the new one, which loads only if there are any. */
export const moveOldGames = async (): Promise<void> => {
  if (!isNewEngineOn()) return;
  const isOld = (id: string) => !readSeasonGameProgress(id)?.engineGame;
  const db = await getDb();
  if (!(await db.saves.findOne().exec()) && !keptSeasonGameIds().some(isOld)) return;
  const { carryOverAll } = await import("@feat/gameplay/engineAdapter");
  await carryOverAll();
};
