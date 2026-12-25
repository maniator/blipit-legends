/**
 * Builds an ExhibitionGameSetup from a season game and its two season teams.
 *
 * Used for games on screen and for skipped ones alike, so both have the same players and
 * the same starting pitchers.
 *
 * NOTE: This function does NOT call reinitSeed. The returned `seed` field is
 * set to `game.derivedSeed` so that GameInner can reinitSeed at the correct
 * point in the game bootstrap sequence (after navigation, before handleStart).
 */
import {
  BODY_WEIGHT_RULESET,
  isPlayoffGame,
  MEASUREMENT_EFFECTS_RULESET,
  resolveRole,
  scheduledTimeOfDay,
  seriesStakesOf,
} from "@blipit/league";
import {
  customTeamToBenchRoster,
  customTeamToDisplayName,
  customTeamToHandednessMap,
  customTeamToLineupOrder,
  customTeamToPitcherRoster,
  customTeamToPlayerOverrides,
} from "@feat/customTeams/adapters/customTeamAdapter";
import type { TeamCustomPlayerOverrides } from "@feat/gameplay/context/playerTypes";
import { umpiresForSeasonGame } from "@feat/gameplay/umpires/assignUmpires";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";
import type { ExhibitionGameSetup, TeamWithRoster } from "@storage/types";

import { loadSeasonTeamRoster } from "./loadSeasonTeamRoster";
import { starterChoices } from "./starterChoices";

/**
 * Index of the pitcher who starts, or null (the first one listed) for a team without rest records.
 * A chosen starter who isn't rested any more gives way to the next in turn.
 */
async function pickStarterIdx(
  db: BallgameDb,
  seasonTeam: SeasonTeamRecord,
  team: TeamWithRoster,
  rulesetVersion: number,
  chosenId: string | null,
): Promise<number | null> {
  const choices = await starterChoices(db, seasonTeam.id, team, rulesetVersion);
  const starter =
    choices.find(({ id, isRested }) => id === chosenId && isRested) ??
    choices.find(({ isNext }) => isNext);
  const idx = team.roster.pitchers.findIndex((pitcher) => pitcher.id === starter?.id);
  return idx >= 0 ? idx : null;
}

/** The team's players, with how rested its pitchers are and who is in the rotation. */
async function withRest(
  db: BallgameDb,
  { id: seasonTeamId }: SeasonTeamRecord,
  { team, rulesetVersion }: { team: TeamWithRoster; rulesetVersion: number },
): Promise<TeamCustomPlayerOverrides> {
  const players = customTeamToPlayerOverrides(team, {
    legacyMeasurements: rulesetVersion < BODY_WEIGHT_RULESET,
  });
  const states = await readStored<SeasonPlayerStateRecord>(db.seasonPlayerState, { seasonTeamId });
  const rest = new Map(states.map((state) => [state.playerId, state.pitcherAvailability]));
  const { pitchers } = team.roster;
  const isInRotation = (id: string) => resolveRole(id, { pitchers }) === "SP";
  const hasRelievers = pitchers.some(({ id }) => !isInRotation(id));
  for (const { id } of pitchers) {
    const condition = rest.get(id);
    if (condition === undefined) continue;
    const startsSoon = hasRelievers && isInRotation(id);
    players[id] = { ...players[id], condition, ...(startsSoon && { startsSoon }) };
  }
  return players;
}

/** @param chosenStarters Who the player wants to start, away and home. */
export async function buildSeasonGameSetup(
  db: BallgameDb,
  game: SeasonGameRecord,
  homeSeasonTeam: SeasonTeamRecord,
  awaySeasonTeam: SeasonTeamRecord,
  managedTeam: 0 | 1 | null,
  chosenStarters: [string | null, string | null] = [null, null],
): Promise<ExhibitionGameSetup> {
  const [homeTeam, awayTeam, seasonDoc] = await Promise.all([
    loadSeasonTeamRoster(db, homeSeasonTeam),
    loadSeasonTeamRoster(db, awaySeasonTeam),
    db.seasons.findOne(game.seasonId).exec(),
  ]);

  if (!homeTeam || !awayTeam) {
    throw new Error(
      `Could not load team docs for game ${game.id}. ` +
        `home=${homeSeasonTeam.customTeamId} away=${awaySeasonTeam.customTeamId}`,
    );
  }

  const rulesetVersion = seasonDoc?.rulesetVersion ?? 1;
  const [awayStarterIdx, homeStarterIdx] = await Promise.all([
    pickStarterIdx(db, awaySeasonTeam, awayTeam, rulesetVersion, chosenStarters[0]),
    pickStarterIdx(db, homeSeasonTeam, homeTeam, rulesetVersion, chosenStarters[1]),
  ]);

  const [awayPlayers, homePlayers] = await Promise.all([
    withRest(db, awaySeasonTeam, { team: awayTeam, rulesetVersion }),
    withRest(db, homeSeasonTeam, { team: homeTeam, rulesetVersion }),
  ]);
  if (rulesetVersion < MEASUREMENT_EFFECTS_RULESET) {
    for (const players of [awayPlayers, homePlayers]) {
      for (const player of Object.values(players)) delete player.physical;
    }
  }
  const schedule = await db.seasonGames.find({ selector: { seasonId: game.seasonId } }).exec();
  // From the disk, because the game before this one may have ended in another tab.
  const series = isPlayoffGame(game)
    ? seriesStakesOf(
        game,
        await readStored<SeasonGameRecord>(db.seasonGames, { seasonId: game.seasonId }),
        { playoffFormat: seasonDoc?.playoffFormat },
      )
    : null;

  return {
    homeTeam: homeSeasonTeam.customTeamId,
    awayTeam: awaySeasonTeam.customTeamId,
    homeTeamLabel: customTeamToDisplayName(homeTeam),
    awayTeamLabel: customTeamToDisplayName(awayTeam),
    managedTeam,
    // Pass seed through so GameInner can reinitSeed at the correct point.
    seed: game.derivedSeed,
    // League season games are tracked via seasonGames records — skip the
    // general-purpose save slot so they don't appear in Load Saved Game.
    disableSave: true,
    // Pass the season game ID so GameInner can mark the game completed in the
    // seasonGames collection and advance currentGameDay when the game ends.
    seasonGameId: game.id,
    timeOfDay: scheduledTimeOfDay(game.derivedSeed),
    umpires: umpiresForSeasonGame({ seasonId: game.seasonId, game, schedule }),
    ...(series && { series }),
    playerOverrides: {
      away: awayPlayers,
      home: homePlayers,
      awayOrder: customTeamToLineupOrder(awayTeam),
      homeOrder: customTeamToLineupOrder(homeTeam),
      awayBench: customTeamToBenchRoster(awayTeam),
      homeBench: customTeamToBenchRoster(homeTeam),
      awayPitchers: customTeamToPitcherRoster(awayTeam),
      homePitchers: customTeamToPitcherRoster(homeTeam),
      awayHandedness: customTeamToHandednessMap(awayTeam),
      homeHandedness: customTeamToHandednessMap(homeTeam),
      startingPitcherIdx: [awayStarterIdx, homeStarterIdx],
    },
  };
}
