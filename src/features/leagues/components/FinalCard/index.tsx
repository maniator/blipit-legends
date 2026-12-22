/**
 * The final on the season page: how it stands, its games, and how to play the next one. Nothing
 * else plays a final, so that nobody skips it by accident.
 */
import * as React from "react";

import { finalGameNumber, type FinalSeries } from "@blipit/league";
import { simulateGame } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { GameActionBtn } from "@feat/leagues/components/styles";
import TeamName from "@feat/leagues/components/TeamName";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { gameBreakdownPath } from "@feat/leagues/utils/gameBreakdownPath";
import { mayReplayLeftGame } from "@feat/leagues/utils/leftGames";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import { simulationProblem } from "@feat/leagues/utils/simulationProblem";
import Icon from "@shared/components/Icon";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import type { LeagueGameLocationState } from "@storage/types";

import FinalMvp from "./FinalMvp";
import {
  Actions,
  Arrow,
  Card,
  CardTitle,
  Game,
  GameLine,
  GameName,
  GameResultLink,
  Games,
  Problem,
  Standing,
} from "./styles";

type Props = {
  season: SeasonRecord;
  seasonTeams: SeasonTeamRecord[];
  series: FinalSeries;
};

const UNKNOWN: SeasonTeamNames = { full: "Unknown team", short: "?" };

const standingOf = (
  { firstPlace, secondPlace, wins, winner, loser }: FinalSeries,
  nameOf: (id: string) => string,
): string => {
  if (winner && loser) return `${nameOf(winner)} won it ${wins[winner]}–${wins[loser]}.`;
  const [first, second] = [wins[firstPlace], wins[secondPlace]];
  if (first + second === 0) {
    return `${nameOf(firstPlace)} against ${nameOf(secondPlace)}. The first to win two games takes the title.`;
  }
  if (first === second) return `Tied ${first}–${second}. The next game decides the title.`;
  const leader = first > second ? firstPlace : secondPlace;
  return `${nameOf(leader)} lead 1–0.`;
};

const NextGame: React.FunctionComponent<{ game: SeasonGameRecord; isPlayers: boolean }> = ({
  game,
  isPlayers,
}) => {
  const navigate = useNavigate();
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const kept = keptLeagueGame(game.id);

  const open = (choice: "manage" | "watch") => {
    const state: LeagueGameLocationState = { choice };
    navigate(leagueGamePath(game.id), { state });
  };

  const simulate = async () => {
    if (!mayReplayLeftGame(game.id)) return;
    setIsSimulating(true);
    setProblem(null);
    try {
      setProblem(simulationProblem(await simulateGame(game.seasonId, game.id)));
    } catch (err: unknown) {
      appLog.error("[FinalCard] simulate error:", err);
      setProblem(
        err instanceof Error ? err.message : "Unable to simulate the game. Please try again.",
      );
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <>
      <Actions>
        {isPlayers && (
          <GameActionBtn
            type="button"
            $variant="primary"
            onClick={() => open("manage")}
            disabled={isSimulating}
            data-testid="play-final-game"
          >
            <Icon name="play" />{" "}
            {kept?.choice === "manage" ? "Continue in Manager Mode" : "Play in Manager Mode"}
          </GameActionBtn>
        )}
        <GameActionBtn
          type="button"
          $variant={isPlayers ? "secondary" : "primary"}
          onClick={() => open("watch")}
          disabled={isSimulating}
          data-testid="watch-final-game"
        >
          <Icon name="watch" /> {kept?.choice === "watch" ? "Continue watching" : "Watch"}
        </GameActionBtn>
        <GameActionBtn
          type="button"
          $variant="secondary"
          onClick={() => void simulate()}
          disabled={isSimulating}
          aria-busy={isSimulating}
          data-testid="simulate-final-game"
        >
          {!isSimulating && <Icon name="skip" />} {isSimulating ? "Simulating…" : "Simulate"}
        </GameActionBtn>
      </Actions>
      {problem && <Problem role="alert">{problem}</Problem>}
    </>
  );
};

const FinalCard: React.FunctionComponent<Props> = ({ season, seasonTeams, series }) => {
  const teamById = new Map(seasonTeams.map((team) => [team.id, team]));
  const namesOf = (id: string) => {
    const team = teamById.get(id);
    return team ? seasonTeamNames(team) : UNKNOWN;
  };
  const isPlayers = (id: string) =>
    season.userCustomTeamId != null && teamById.get(id)?.customTeamId === season.userCustomTeamId;

  const nextGame =
    season.status === "active" ? series.games.find((game) => finalScoreOf(game) === null) : null;
  const winner = series.winner && teamById.get(series.winner);

  return (
    <Card aria-labelledby="final-title" data-testid="final-card">
      <CardTitle id="final-title">The final</CardTitle>
      <Standing role="status">{standingOf(series, (id) => namesOf(id).full)}</Standing>
      <Games>
        {series.games.map((game) => {
          const away = namesOf(game.awaySeasonTeamId);
          const home = namesOf(game.homeSeasonTeamId);
          const name = `Game ${finalGameNumber(game)}`;
          const score = finalScoreOf(game);
          return (
            <Game key={game.id}>
              {score ? (
                <GameResultLink
                  to={gameBreakdownPath(season.id, game.id)}
                  aria-label={`${name}: ${away.full} ${score.awayScore}, ${home.full} ${score.homeScore}. Open the box score`}
                >
                  <GameName>{name}</GameName>
                  <span>
                    <TeamName names={away} /> {score.awayScore}, <TeamName names={home} />{" "}
                    {score.homeScore}
                  </span>
                  <Arrow aria-hidden="true">›</Arrow>
                </GameResultLink>
              ) : (
                <GameLine>
                  <GameName>{name}</GameName>
                  <span>
                    <TeamName names={away} /> @ <TeamName names={home} />
                  </span>
                </GameLine>
              )}
              {game === nextGame && (
                <NextGame
                  game={game}
                  isPlayers={isPlayers(game.homeSeasonTeamId) || isPlayers(game.awaySeasonTeamId)}
                />
              )}
            </Game>
          );
        })}
      </Games>
      {winner && <FinalMvp gameIds={series.games.map(({ id }) => id)} winner={winner} />}
    </Card>
  );
};

export default FinalCard;
