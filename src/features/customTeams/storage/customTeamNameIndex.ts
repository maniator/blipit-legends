import { getChangedDocumentsSince, type RxCollection } from "rxdb";

import type { TeamRecord } from "@storage/types";

/**
 * Returns a copy of `team` whose `nameLowercase` is derived from `name`.
 *
 * Every write path that stores a team from outside the app (older export files, save
 * bundles) must go through this. `nameLowercase` is an indexed field, and IndexedDB leaves
 * a doc out of an index when the indexed field is missing, so a team stored without it
 * silently disappears from `listCustomTeams()`.
 */
export function withNameLowercase<T extends { name: string }>(
  team: T,
): T & { nameLowercase: string } {
  return { ...team, nameLowercase: team.name.toLowerCase() };
}

/**
 * Brings back teams that were stored without `nameLowercase` and are therefore hidden from
 * the team lists. Only the missing field is written; everything else on the doc, including
 * `updatedAt` and `name`, stays as it was. A restored team may share its name with another
 * team, which imports already allow; both are kept because they have different ids.
 *
 * Reads through the storage's change index rather than `find()`: a normal query may run on
 * the very index these docs are missing from.
 *
 * @returns The number of teams restored.
 * @throws The first write error, after every hidden team has been tried.
 */
export async function restoreTeamsMissingNameLowercase(
  teams: RxCollection<TeamRecord>,
): Promise<number> {
  const { documents } = await getChangedDocumentsSince(
    teams.storageInstance,
    Number.MAX_SAFE_INTEGER,
  );
  const hiddenIds = documents
    .filter((d) => !d._deleted && typeof d.nameLowercase !== "string" && typeof d.name === "string")
    .map((d) => d.id);
  if (hiddenIds.length === 0) return 0;

  const hiddenDocs = await teams.findByIds(hiddenIds).exec();
  // `patch`, not `incrementalPatch`: if the storage write fails, the incremental queue never
  // settles, which would hang app startup. `patch` rejects, and also refuses to write over a
  // change another tab made in the meantime.
  const results = await Promise.allSettled(
    Array.from(hiddenDocs.values()).map((doc) =>
      doc.patch({ nameLowercase: doc.name.toLowerCase() }),
    ),
  );
  const failure = results.find((r) => r.status === "rejected");
  if (failure) throw failure.reason;
  return results.length;
}
