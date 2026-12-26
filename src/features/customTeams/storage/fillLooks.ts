import { parseLook, playerLooks } from "@blipit/league";
import { getChangedDocumentsSince, type RxCollection, type RxDocumentData } from "rxdb";

import type { PlayerRecord } from "@storage/types";

/**
 * Gives every player who has none a look, and saves it with them. Players from before looks were
 * saved get the one that 3D drew for them until then.
 *
 * A saved look is never changed. Nothing else on the player is either, `updatedAt` included.
 *
 * It is safe to stop halfway or to run again. A player whom another tab writes to in the meantime
 * is left for the next load.
 *
 * @returns How many players got a look.
 */
export async function fillLooks(players: RxCollection<PlayerRecord>): Promise<number> {
  const { documents: stored } = await getChangedDocumentsSince(
    players.storageInstance,
    Number.MAX_SAFE_INTEGER,
  );
  const teams = new Map<string, RxDocumentData<PlayerRecord>[]>();
  for (const player of stored) {
    if (player._deleted) continue;
    const team = teams.get(player.teamId);
    if (team) team.push(player);
    else teams.set(player.teamId, [player]);
  }

  const writes = [...teams].flatMap(([teamId, team]) => {
    const without = team.filter(({ look }) => !parseLook(look));
    if (without.length === 0) return [];
    const ordered = [...team].sort((a, b) => a.orderIndex - b.orderIndex);
    const roster = {
      hitters: ordered.filter(({ section }) => section !== "pitchers"),
      pitchers: ordered.filter(({ section }) => section === "pitchers"),
    };
    const looks = playerLooks(teamId, roster, { seenBefore: true });
    return without.map((previous) => ({
      previous,
      document: { ...previous, look: looks.get(previous.id) },
    }));
  });
  if (writes.length === 0) return 0;

  const { error } = await players.storageInstance.bulkWrite(writes, "fill-looks");
  const failure = error.find(({ status }) => status !== 409);
  if (failure) throw new Error(`Could not save a player's look (${failure.status})`);
  return writes.length - error.length;
}
