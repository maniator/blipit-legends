import * as React from "react";

import {
  type BestGame,
  bestGames,
  deriveStandings,
  type SeasonLeader,
  seasonLeaders,
  type TeamStandingRow,
} from "@blipit/league";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { teamColorsOf } from "@shared/utils/teamColors";

import type {
  BatterGameStatRecord,
  PitcherGameStatRecord,
  TeamColors,
  TeamRecord,
} from "@storage/types";

export interface RecapTeam {
  record: SeasonTeamRecord;
  colors: TeamColors;
}

export interface SeasonRecapData {
  loading: boolean;
  teams: RecapTeam[];
  standings: TeamStandingRow[];
  leaders: SeasonLeader[];
  bestGames: BestGame[];
  /** Games that count in the standings but whose player stats were never saved. */
  gamesWithoutStats: number;
}

const isForfeit = ({ boxscore }: SeasonGameRecord): boolean =>
  (boxscore as { lineScore?: number[][] } | null)?.lineScore?.[0].length === 0;

/** Everything a finished season has to look back on, worked out from what was saved. */
export function useSeasonRecap(seasonId: string): SeasonRecapData {
  const ofSeason = React.useMemo(() => ({ selector: { seasonId } }), [seasonId]);
  const { records: seasonTeams, loading: teamsLoading } = useStoredRecords<SeasonTeamRecord>(
    "seasonTeams",
    ofSeason,
  );
  const { records: games, loading: gamesLoading } = useStoredRecords<SeasonGameRecord>(
    "seasonGames",
    ofSeason,
  );

  const clubsQuery = React.useMemo(
    () => ({ selector: { id: { $in: seasonTeams.map(({ customTeamId }) => customTeamId) } } }),
    [seasonTeams],
  );
  const linesQuery = React.useMemo(
    () => ({ selector: { gameId: { $in: games.map(({ id }) => id) } } }),
    [games],
  );
  const { records: clubs, loading: clubsLoading } = useStoredRecords<TeamRecord>(
    "teams",
    clubsQuery,
  );
  const { records: batterLines, loading: battersLoading } = useStoredRecords<BatterGameStatRecord>(
    "batterGameStats",
    linesQuery,
  );
  const { records: pitcherLines, loading: pitchersLoading } =
    useStoredRecords<PitcherGameStatRecord>("pitcherGameStats", linesQuery);

  return React.useMemo(() => {
    const clubById = new Map(clubs.map((club) => [club.id, club]));
    const recorded = new Set(batterLines.map(({ gameId }) => gameId));
    return {
      loading: teamsLoading || gamesLoading || clubsLoading || battersLoading || pitchersLoading,
      teams: seasonTeams.map((record) => ({
        record,
        // A deleted team keeps the colors its id stands for.
        colors: teamColorsOf(clubById.get(record.customTeamId) ?? { id: record.customTeamId }),
      })),
      standings: deriveStandings(
        games,
        seasonTeams.map(({ id }) => id),
      ),
      leaders: seasonLeaders(batterLines, pitcherLines),
      bestGames: bestGames(games),
      gamesWithoutStats: games.filter(
        (game) => game.status === "completed" && !isForfeit(game) && !recorded.has(game.id),
      ).length,
    };
  }, [
    seasonTeams,
    games,
    clubs,
    batterLines,
    pitcherLines,
    teamsLoading,
    gamesLoading,
    clubsLoading,
    battersLoading,
    pitchersLoading,
  ]);
}
