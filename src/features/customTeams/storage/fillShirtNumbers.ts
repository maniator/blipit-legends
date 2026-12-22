import { shirtNumbers } from "@blipit/league";
import { getChangedDocumentsSince, type RxCollection, type RxDocumentData } from "rxdb";

import type { PlayerRecord } from "@storage/types";

import { FREE_AGENT_TEAM_ID } from "./schemaV1";

/**
 * Gives every player on a team a shirt number of their own, and saves it with them. Teams from
 * before numbers were saved have none.
 *
 * Players who have a number keep it. Two on a team can only have the same one after an import by
 * an older version, or edits in two tabs: the first by id keeps it. Nothing else on the player changes, `updatedAt` included.
 *
 * It is safe to stop halfway or to run again, because the numbers follow from the ids. A player
 * whom another tab writes to in the meantime is left for the next load.
 *
 * @returns How many players got a number.
 */
export async function fillShirtNumbers(players: RxCollection<PlayerRecord>): Promise<number> {
  const { documents: stored } = await getChangedDocumentsSince(
    players.storageInstance,
    Number.MAX_SAFE_INTEGER,
  );
  const teams = new Map<string, RxDocumentData<PlayerRecord>[]>();
  for (const player of stored) {
    if (player._deleted || player.teamId === FREE_AGENT_TEAM_ID) continue;
    const team = teams.get(player.teamId);
    if (team) team.push(player);
    else teams.set(player.teamId, [player]);
  }

  const writes = [...teams].flatMap(([teamId, team]) => {
    const numbers = shirtNumbers(
      teamId,
      team.sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
    return team.flatMap((previous) => {
      const jerseyNumber = numbers.get(previous.id);
      return previous.jerseyNumber === jerseyNumber
        ? []
        : [{ previous, document: { ...previous, jerseyNumber } }];
    });
  });
  if (writes.length === 0) return 0;

  const { error } = await players.storageInstance.bulkWrite(writes, "fill-shirt-numbers");
  const failure = error.find(({ status }) => status !== 409);
  if (failure) throw new Error(`Could not save a shirt number (${failure.status})`);
  return writes.length - error.length;
}
