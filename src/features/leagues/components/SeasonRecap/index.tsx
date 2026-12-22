import * as React from "react";

import type { BestGame, BestGameKind, SeasonLeaderKind } from "@blipit/league";
import TeamColorChip from "@feat/customTeams/components/TeamColorChip";
import type { SeasonRecord } from "@feat/league/storage/types";
import SeasonStandings from "@feat/leagues/components/SeasonStandings";
import TeamName from "@feat/leagues/components/TeamName";
import { useReturnToSpot } from "@feat/leagues/hooks/useReturnToSpot";
import {
  type GameBreakdownLocationState,
  gameBreakdownPath,
} from "@feat/leagues/utils/gameBreakdownPath";
import { type SeasonPlayerLocationState, seasonPlayerPath } from "@feat/leagues/utils/leaguePaths";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import ChampionCard from "./ChampionCard";
import { formatWinPct } from "./format";
import {
  GameKind,
  GameLink,
  GameList,
  GameNote,
  GameScore,
  LeaderGrid,
  LeaderLabel,
  LeaderLink,
  LeaderName,
  LeaderTeam,
  LeaderValue,
  Loading,
  Note,
  SectionHeading,
  Tied,
} from "./styles";
import { useSeasonRecap } from "./useSeasonRecap";

const LEADERS: Record<SeasonLeaderKind, { label: string; format: (value: number) => string }> = {
  avg: { label: "Batting average", format: formatWinPct },
  hr: { label: "Home runs", format: String },
  rbi: { label: "Runs batted in", format: String },
  era: { label: "Earned run average", format: (value) => value.toFixed(2) },
  strikeouts: { label: "Strikeouts", format: String },
  saves: { label: "Saves", format: String },
};

const GAME_LABELS: Record<BestGameKind, string> = {
  comeback: "Biggest comeback",
  longest: "Longest game",
  "biggest-win": "Biggest win",
  "most-runs": "Most runs",
};

const gameNote = ({ kind, deficit, innings, awayScore, homeScore }: BestGame): string =>
  ({
    comeback: `Won after trailing by ${deficit}`,
    longest: `${innings} innings`,
    "biggest-win": `Won by ${Math.abs(awayScore - homeScore)}`,
    "most-runs": `${awayScore + homeScore} runs between them`,
  })[kind];

type Props = {
  season: SeasonRecord;
  /** What the Back button of a player or game opened from here says. */
  backLabel: string;
  /** The last game was played on this very page, so the champion gets the focus. */
  justFinished?: boolean;
  /** Shown right under the champion. */
  children?: React.ReactNode;
};

/** A finished season worth looking back at: the champion, the leaders, the standings, the games. */
const SeasonRecap: React.FunctionComponent<Props> = ({
  season,
  backLabel,
  justFinished,
  children,
}) => {
  const { loading, teams, standings, leaders, bestGames, gamesWithoutStats } = useSeasonRecap(
    season.id,
  );
  const { pageRef, rememberSpot } = useReturnToSpot(loading ? 0 : 1);
  // On phones the page around this one scrolls.
  const findPage = React.useCallback(
    (recap: HTMLDivElement | null) => {
      pageRef.current = (recap?.parentElement as HTMLDivElement | null) ?? null;
    },
    [pageRef],
  );
  if (loading) return <Loading role="status">Loading…</Loading>;

  const champion = teams.find(({ record }) => record.id === season.championTeamId);
  const teamById = new Map(teams.map((team) => [team.record.id, team]));
  const teamByClub = new Map(teams.map((team) => [team.record.customTeamId, team]));
  const playerState: SeasonPlayerLocationState = { openedFrom: backLabel };
  const gameState: GameBreakdownLocationState = { openedFrom: backLabel };

  return (
    <div ref={findPage} data-testid="season-recap">
      {champion && (
        <ChampionCard
          season={season}
          champion={champion}
          teams={teams}
          standings={standings}
          takesFocus={justFinished}
        />
      )}
      {children}

      {(leaders.length > 0 || gamesWithoutStats > 0) && (
        <section aria-labelledby="season-leaders">
          <SectionHeading id="season-leaders">Season leaders</SectionHeading>
          <LeaderGrid>
            {leaders.map(({ kind, playerId, teamId, name, value, tiedWith }) => {
              const team = teamByClub.get(teamId);
              if (!team) return null;
              const { label, format } = LEADERS[kind];
              return (
                <li key={kind} id={`leader-${kind}`}>
                  <LeaderLink
                    to={seasonPlayerPath(season.id, team.record.id, playerId)}
                    state={playerState}
                    onClick={() => rememberSpot(`leader-${kind}`)}
                    data-testid={`leader-${kind}`}
                  >
                    <LeaderLabel>{label}</LeaderLabel>
                    <LeaderValue>{format(value)}</LeaderValue>
                    <LeaderName>
                      {name}
                      {tiedWith > 0 && (
                        <Tied>
                          {" "}
                          and {tiedWith} {tiedWith === 1 ? "other" : "others"}
                        </Tied>
                      )}
                    </LeaderName>
                    <LeaderTeam>
                      <TeamColorChip colors={team.colors} />
                      {seasonTeamNames(team.record).short}
                    </LeaderTeam>
                  </LeaderLink>
                </li>
              );
            })}
          </LeaderGrid>
          {gamesWithoutStats > 0 && (
            <Note>
              {leaders.length === 0
                ? "No player stats were saved with the games of this season."
                : `${gamesWithoutStats} older ${gamesWithoutStats === 1 ? "game isn’t" : "games aren’t"} in these numbers.`}
            </Note>
          )}
        </section>
      )}

      {standings.length > 0 && (
        <section aria-labelledby="final-standings">
          <SectionHeading id="final-standings">Final standings</SectionHeading>
          <SeasonStandings
            seasonId={season.id}
            standings={standings}
            seasonTeams={teams.map(({ record }) => record)}
          />
        </section>
      )}

      {bestGames.length > 0 && (
        <section aria-labelledby="best-games">
          <SectionHeading id="best-games">Games to remember</SectionHeading>
          <GameList>
            {bestGames.map((best) => {
              const { kind, game, awayScore, homeScore } = best;
              const away = teamById.get(game.awaySeasonTeamId);
              const home = teamById.get(game.homeSeasonTeamId);
              if (!away || !home) return null;
              return (
                <li key={kind} id={`game-${kind}`}>
                  <GameLink
                    to={gameBreakdownPath(season.id, game.id)}
                    state={gameState}
                    onClick={() => rememberSpot(`game-${kind}`)}
                    data-testid={`best-game-${kind}`}
                  >
                    <GameKind>{GAME_LABELS[kind]}</GameKind>
                    <GameScore>
                      <TeamName names={seasonTeamNames(away.record)} /> {awayScore},{" "}
                      <TeamName names={seasonTeamNames(home.record)} /> {homeScore}
                    </GameScore>
                    <GameNote>
                      {gameNote(best)} · Day {game.gameDay + 1}
                    </GameNote>
                  </GameLink>
                </li>
              );
            })}
          </GameList>
        </section>
      )}
    </div>
  );
};

export default SeasonRecap;
