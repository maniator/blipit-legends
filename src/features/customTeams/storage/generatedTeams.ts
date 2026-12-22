import type { GeneratedLeagueTeam } from "@feat/league/autogen/generateLeagueTeams";

import type { BallgameDb } from "@storage/db";
import { generatePlayerId } from "@storage/generateId";
import type { TeamPlayer, TeamRecord } from "@storage/types";

import { getLockedTeamIds, makeCustomTeamStore } from "./customTeamStore";

const RECIPE_KEYS = ["baseSeed", "theme", "parity", "version"] as const;

const isSameRecipe = (a: TeamRecord["autogen"], b: TeamRecord["autogen"]): boolean =>
  !!a && !!b && RECIPE_KEYS.every((key) => a[key] === b[key]);

/** "Rockets", or "Rockets 2" when there are Rockets already. */
function freeName(name: string, taken: Set<string>): string {
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${name} ${n}`;
  return candidate;
}

/** Player ids follow from the seed, so another team from the same seed may already have them. */
async function withFreePlayerIds(
  db: BallgameDb,
  roster: GeneratedLeagueTeam["roster"],
): Promise<GeneratedLeagueTeam["roster"]> {
  const ids = [...roster.lineup, ...(roster.bench ?? []), ...roster.pitchers].map(({ id }) => id);
  if ((await db.players.findByIds(ids).exec()).size === 0) return roster;
  const renew = (players: TeamPlayer[]) => players.map((p) => ({ ...p, id: generatePlayerId() }));
  return {
    ...roster,
    lineup: renew(roster.lineup),
    bench: renew(roster.bench ?? []),
    pitchers: renew(roster.pitchers),
  };
}

/**
 * Saves the teams generated for a new season and returns their ids, in order.
 *
 * It never replaces a team: earlier seasons and career stats still refer to the old ones.
 * A team that was already saved from the same recipe is used again, and a different team with
 * the same name makes the new one "Rockets 2".
 *
 * @param chosenIds Teams that are in the season already.
 * @throws When a team that would be used again is playing in another active season.
 */
export async function saveGeneratedTeams(
  db: BallgameDb,
  generated: GeneratedLeagueTeam[],
  chosenIds: string[] = [],
): Promise<string[]> {
  const store = makeCustomTeamStore(() => Promise.resolve(db));
  const existing = await store.listCustomTeams({ includeArchived: true, withRoster: false });
  const takenNames = new Set(existing.map(({ name }) => name.toLowerCase()));
  const lockedIds = await getLockedTeamIds(db);

  const ids: string[] = [];
  for (const team of generated) {
    const saved = existing.find(
      ({ id, name, autogen }) =>
        name === team.name && isSameRecipe(autogen, team.autogen) && !chosenIds.includes(id),
    );
    if (saved && lockedIds.has(saved.id)) {
      throw new Error(
        `The ${saved.name} are playing in another season. Finish or abandon it first, or pick another seed.`,
      );
    }
    if (saved) {
      // The app may have been closed before the players were saved.
      const hasPlayers = await db.players.findOne({ selector: { teamId: saved.id } }).exec();
      if (!hasPlayers) {
        await store.updateCustomTeam(saved.id, {
          roster: await withFreePlayerIds(db, team.roster),
        });
      }
      ids.push(saved.id);
      continue;
    }
    const name = freeName(team.name, takenNames);
    takenNames.add(name.toLowerCase());
    const { id, ...input } = team;
    await store.createCustomTeam(
      { ...input, name, roster: await withFreePlayerIds(db, team.roster) },
      { id },
    );
    ids.push(id);
  }
  return ids;
}
