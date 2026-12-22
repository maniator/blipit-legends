import {
  getPitcherFatigueConstants,
  isPlayoffGame,
  resolveRole,
  selectPitchers,
} from "@blipit/league";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";
import type { PitcherGameStatRecord, TeamWithRoster } from "@storage/types";

/** A starting pitcher, before a league game. */
export interface Starter {
  id: string;
  name: string;
  /** 1 for a pitcher of the team's last game. */
  daysSincePitching: number;
  /** How many games from now this pitcher is rested. 0 when rested already. */
  readyIn: number;
  /** Tired pitchers can't be chosen. */
  isRested: boolean;
  /** Whose turn it is, and who starts when nobody is chosen. */
  isNext: boolean;
}

/** The same, with what helps the player choose. */
export interface StarterChoice extends Starter {
  /** The pitcher's regular season, or null without any innings. */
  season: { outsPitched: number; earnedRuns: number; strikeouts: number } | null;
}

/** What each pitcher of a team did in the regular season, by player id. */
export const seasonPitching = async (
  db: BallgameDb,
  { seasonId, customTeamId }: SeasonTeamRecord,
) => {
  const games = await readStored<SeasonGameRecord>(db.seasonGames, {
    seasonId,
    status: "completed",
  });
  const gameIds = games.filter((game) => !isPlayoffGame(game)).map(({ id }) => id);
  const lines = await readStored<PitcherGameStatRecord>(db.pitcherGameStats, {
    gameId: { $in: gameIds },
    teamId: customTeamId,
  });
  const seasons = new Map<string, NonNullable<StarterChoice["season"]>>();
  for (const { playerId, outsPitched, earnedRuns, strikeoutsRecorded } of lines) {
    const soFar = seasons.get(playerId);
    seasons.set(playerId, {
      outsPitched: (soFar?.outsPitched ?? 0) + outsPitched,
      earnedRuns: (soFar?.earnedRuns ?? 0) + earnedRuns,
      strikeouts: (soFar?.strikeouts ?? 0) + strikeoutsRecorded,
    });
  }
  return seasons;
};

/** A team's starters in roster order. Empty without a record of their rest. */
export async function starterChoices(
  db: BallgameDb,
  seasonTeamId: string,
  { roster: { pitchers } }: TeamWithRoster,
  rulesetVersion: number,
): Promise<Starter[]> {
  // From the disk: another tab may have played the game before this one.
  const playerStates = await readStored<SeasonPlayerStateRecord>(db.seasonPlayerState, {
    seasonTeamId,
  });
  const { startingPitcherId } = selectPitchers({
    seasonTeamId,
    rosterSnapshot: { pitchers },
    playerStates,
    rulesetVersion,
  });
  const { spEligibilityThreshold, spRecovery } = getPitcherFatigueConstants(rulesetVersion);
  const daysToRest = Object.values(spRecovery).findIndex(
    (ready) => ready >= spEligibilityThreshold,
  );
  const stateOf = new Map(playerStates.map((state) => [state.playerId, state]));

  return pitchers.flatMap(({ id, name, pitchingRole }) => {
    const state = stateOf.get(id);
    // One who does both can be chosen, also when five others take turns.
    const isInRotation = resolveRole(id, { pitchers }) === "SP";
    if (!state || !(isInRotation || pitchingRole === "SP/RP")) return [];
    // A reliever is ready to relieve again sooner than to start.
    const isRested =
      state.pitcherAvailability >= spEligibilityThreshold &&
      (isInRotation || state.pitcherDaysRest >= daysToRest);
    return {
      id,
      name,
      daysSincePitching: state.pitcherDaysRest + 1,
      readyIn: isRested ? 0 : Math.max(1, daysToRest - state.pitcherDaysRest),
      isRested,
      isNext: id === startingPitcherId,
    };
  });
}
