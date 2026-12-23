import { pickClubColors } from "@blipit/league";
import type { GeneratedLeagueTeam } from "@feat/league/autogen/generateLeagueTeams";
import { teamColorsOf } from "@shared/utils/teamColors";

import type { BallgameDb } from "@storage/db";
import { generatePlayerId } from "@storage/generateId";
import type { TeamPlayer, TeamRecord } from "@storage/types";

import { getLockedTeamIds, makeCustomTeamStore } from "./customTeamStore";

const RECIPE_KEYS = ["baseSeed", "theme", "parity", "version"] as const;

const isSameRecipe = (a: TeamRecord["autogen"], b: TeamRecord["autogen"]): boolean =>
  !!a && !!b && RECIPE_KEYS.every((key) => a[key] === b[key]);

const fullName = ({ city, name }: { city?: string; name: string }): string =>
  `${city ?? ""} ${name}`.toLowerCase();

/** "Rockets", or "Rockets 2" when that city has Rockets already. */
function freeName({ city, name }: GeneratedLeagueTeam, taken: Set<string>): string {
  let candidate = name;
  for (let n = 2; taken.has(fullName({ city, name: candidate })); n++) candidate = `${name} ${n}`;
  return candidate;
}

/** Whether `saved` is this generated team from an earlier attempt, perhaps with a number. */
const isSavedCopy = (saved: TeamRecord, team: GeneratedLeagueTeam): boolean =>
  isSameRecipe(saved.autogen, team.autogen) &&
  saved.city === team.city &&
  saved.name.replace(/ \d+$/, "") === team.name.replace(/ \d+$/, "");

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
 * Works out what saving the generated teams will do, without saving anything.
 *
 * @throws When a team that would be used again is playing in another active season.
 */
async function planTeams(db: BallgameDb, generated: GeneratedLeagueTeam[], chosenIds: string[]) {
  const store = makeCustomTeamStore(() => Promise.resolve(db));
  const existing = await store.listCustomTeams({ includeArchived: true, withRoster: false });
  const takenNames = new Set(existing.map(fullName));
  const lockedIds = await getLockedTeamIds(db);

  const savedCopies = generated.map((team) => {
    const copies = existing.filter((t) => !chosenIds.includes(t.id) && isSavedCopy(t, team));
    const free = copies.find(({ id }) => !lockedIds.has(id));
    if (!free && copies.length > 0) {
      throw new Error(
        `The ${copies[0].city} ${copies[0].name} are playing in another league. Finish or abandon that season first, or pick another seed.`,
      );
    }
    return free;
  });

  const wornColors = existing.filter(({ id }) => chosenIds.includes(id)).map(teamColorsOf);
  for (const saved of savedCopies) if (saved) wornColors.push(teamColorsOf(saved));
  const newTeams = generated.filter((_, i) => !savedCopies[i]);
  const newColors = pickClubColors(newTeams, wornColors);

  return generated.map((team, i) => {
    const saved = savedCopies[i];
    if (saved) return { team, saved, name: saved.name, colors: teamColorsOf(saved) };
    const name = freeName(team, takenNames);
    takenNames.add(fullName({ city: team.city, name }));
    return { team, saved, name, colors: newColors[newTeams.indexOf(team)] };
  });
}

/** The names, with the city, that `saveGeneratedTeams` will give these teams. */
export async function namesOfGeneratedTeams(
  db: BallgameDb,
  generated: GeneratedLeagueTeam[],
  chosenIds: string[] = [],
): Promise<string[]> {
  const plan = await planTeams(db, generated, chosenIds);
  return plan.map(({ team, name }) => `${team.city} ${name}`);
}

/**
 * Saves the teams generated for a new season and returns their ids, in order.
 *
 * It never replaces a team: earlier seasons and career stats still refer to the old ones.
 * A team that was already saved from the same recipe is used again, and a different team with
 * the same city and name makes the new one "Rockets 2".
 * New teams get colors that no other team of the season wears.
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
  // Planned for all teams before saving any, so that an error leaves nothing behind.
  const plan = await planTeams(db, generated, chosenIds);

  const ids: string[] = [];
  for (const { team, saved, name, colors } of plan) {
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
    const { id, ...input } = team;
    await store.createCustomTeam(
      { ...input, name, colors, roster: await withFreePlayerIds(db, team.roster) },
      { id },
    );
    ids.push(id);
  }
  return ids;
}
