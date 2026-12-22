import * as React from "react";

import {
  type BestGame,
  bestGames,
  deriveStandings,
  isPlayoffGame,
  type PlayoffSeries,
  playoffSeriesOf,
  type SeasonLeader,
  seasonLeaders,
  type TeamStandingRow,
} from "@blipit/league";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { seasonTeamLogo } from "@feat/leagues/utils/seasonTeamLogo";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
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
  logo: TeamWithLogo;
}

export interface SeasonRecapData {
  loading: boolean;
  teams: RecapTeam[];
  games: SeasonGameRecord[];
  /** Of the regular season. */
  standings: TeamStandingRow[];
  /** The playoffs, the final last. Empty for a season that the best record won. */
  series: PlayoffSeries[];
  /** Of the regular season, as in the record books. */
  leaders: SeasonLeader[];
  bestGames: BestGame[];
  /** Games that count in the standings but whose player stats were never saved. */
  gamesWithoutStats: number;
}

const isForfeit = ({ boxscore }: SeasonGameRecord): boolean =>
  (boxscore as { lineScore?: number[][] } | null)?.lineScore?.[0].length === 0;

/** Everything a finished season has to look back on, worked out from what was saved. */
export function useSeasonRecap({
  id: seasonId,
  rulesetVersion,
  playoffFormat,
}: Pick<SeasonRecord, "id" | "rulesetVersion" | "playoffFormat">): SeasonRecapData {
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
    const regularGames = games.filter((game) => !isPlayoffGame(game));
    const regularIds = new Set(regularGames.map(({ id }) => id));
    const isRegular = ({ gameId }: { gameId: string }) => regularIds.has(gameId);
    const recorded = new Set(batterLines.map(({ gameId }) => gameId));
    return {
      loading: teamsLoading || gamesLoading || clubsLoading || battersLoading || pitchersLoading,
      teams: seasonTeams.map((record) => {
        // A deleted team keeps the colors its id stands for, and the logo of its name.
        const logo = clubById.get(record.customTeamId) ?? seasonTeamLogo(record);
        return { record, logo, colors: teamColorsOf(logo) };
      }),
      games,
      standings: deriveStandings(
        games,
        seasonTeams.map(({ id }) => id),
        rulesetVersion,
      ),
      series: playoffSeriesOf(games, { playoffFormat }),
      leaders: seasonLeaders(batterLines.filter(isRegular), pitcherLines.filter(isRegular)),
      bestGames: bestGames(games),
      gamesWithoutStats: regularGames.filter(
        (game) => game.status === "completed" && !isForfeit(game) && !recorded.has(game.id),
      ).length,
    };
  }, [
    seasonTeams,
    games,
    rulesetVersion,
    playoffFormat,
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
