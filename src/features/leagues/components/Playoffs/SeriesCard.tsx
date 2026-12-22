/**
 * One playoff series on the season page: how it stands, its games, and how to play the next one.
 * Nothing else plays a playoff game, so that nobody skips one by accident.
 */
import * as React from "react";

import { gamesIfNeeded, playoffGameOf, type PlayoffSeries } from "@blipit/league";
import { simulateGame } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import TeamName from "@feat/leagues/components/TeamName";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import {
  type GameBreakdownLocationState,
  gameBreakdownPath,
} from "@feat/leagues/utils/gameBreakdownPath";
import { mayReplayLeftGame } from "@feat/leagues/utils/leftGames";
import { isSemifinal, SERIES_TITLE } from "@feat/leagues/utils/playoffNames";
import type { SeasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import { seriesStanding } from "@feat/leagues/utils/seriesStanding";
import { simulationProblem } from "@feat/leagues/utils/simulationProblem";
import Icon from "@shared/components/Icon";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import type { LeagueGameLocationState } from "@storage/types";

import FinalMvp from "./FinalMvp";
import { focusIfLost } from "./focusIfLost";
import {
  ActionButton,
  Actions,
  Arrow,
  Card,
  CardTitle,
  Game,
  GameLine,
  GameName,
  GameResultLink,
  Games,
  LeftGame,
  Problem,
  Standing,
  Waiting,
} from "./styles";

type Props = {
  season: SeasonRecord;
  series: PlayoffSeries;
  namesOf: (seasonTeamId: string) => SeasonTeamNames;
  isPlayers: (seasonTeamId: string) => boolean;
  winningTeam: SeasonTeamRecord | null;
  /** Whether its next game waits for one of the other semifinal. */
  isWaiting: boolean;
  /** Whether all of the games that are left are being simulated. */
  isBusy: boolean;
  /** What the player should know about their own team. */
  news: string | null;
  /** Whether the card takes the place of the button that the player just pressed. */
  takesFocus: boolean;
  /** What the Back button of a box score says. Left out, it leads to this season's page. */
  openedFrom?: string;
};

const resultId = (gameId: string) => `result-${gameId}`;

type NextGameProps = {
  game: SeasonGameRecord;
  away: SeasonTeamNames;
  home: SeasonTeamNames;
  /** Whether the player's own team is in it. */
  isPlayers: boolean;
  isSemi: boolean;
  isBusy: boolean;
  onSimulate: (gameId: string) => void;
};

const NextGame: React.FunctionComponent<NextGameProps> = ({
  game,
  away,
  home,
  isPlayers,
  isSemi,
  isBusy,
  onSimulate,
}) => {
  const navigate = useNavigate();
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const kept = keptLeagueGame(game.id);
  const isDisabled = isSimulating || isBusy;
  // Two semifinals have the same buttons. A label has to begin with the words on its button.
  const about = `: ${SERIES_TITLE[playoffGameOf(game)?.round ?? "final"]}, game ${playoffGameOf(game)?.number}, ${away.full} at ${home.full}`;

  const manageText =
    kept?.choice === "manage" ? "Continue in Manager Mode" : "Play in Manager Mode";
  const watchText = kept?.choice === "watch" ? "Continue watching" : "Watch";
  const simulateText = isSimulating ? "Simulating…" : "Simulate";

  const open = (choice: "manage" | "watch") => {
    const state: LeagueGameLocationState = { choice };
    navigate(leagueGamePath(game.id), { state });
  };

  const maySimulate = () =>
    isPlayers && !kept
      ? window.confirm(
          `Simulate game ${playoffGameOf(game)?.number} of ${isSemi ? "your semifinal" : "the final"}? You won't manage your team, and it can't be played again.`,
        )
      : mayReplayLeftGame(game.id);

  const simulate = async () => {
    if (!maySimulate()) return;
    onSimulate(game.id);
    setIsSimulating(true);
    setProblem(null);
    try {
      setProblem(simulationProblem(await simulateGame(game.seasonId, game.id)));
    } catch (err: unknown) {
      appLog.error("[SeriesCard] simulate error:", err);
      setProblem(
        err instanceof Error ? err.message : "Unable to simulate the game. Please try again.",
      );
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <>
      {kept && (
        <LeftGame>
          Left in inning {kept.inning}, <TeamName names={away} /> {kept.score[0]},{" "}
          <TeamName names={home} /> {kept.score[1]}
        </LeftGame>
      )}
      <Actions>
        {isPlayers && (
          <ActionButton
            type="button"
            $primary
            onClick={() => open("manage")}
            disabled={isDisabled}
            aria-label={manageText + about}
            data-testid="play-playoff-game"
          >
            <Icon name="play" /> {manageText}
          </ActionButton>
        )}
        <ActionButton
          type="button"
          $primary={!isPlayers}
          onClick={() => open("watch")}
          disabled={isDisabled}
          aria-label={watchText + about}
          data-testid="watch-playoff-game"
        >
          <Icon name="watch" /> {watchText}
        </ActionButton>
        <ActionButton
          type="button"
          $primary={false}
          onClick={() => void simulate()}
          disabled={isDisabled}
          aria-busy={isSimulating}
          aria-label={simulateText + about}
          data-testid="simulate-playoff-game"
        >
          {!isSimulating && <Icon name="skip" />} {simulateText}
        </ActionButton>
      </Actions>
      {problem && <Problem role="alert">{problem}</Problem>}
    </>
  );
};

const SeriesCard: React.FunctionComponent<Props> = ({
  season,
  series,
  namesOf,
  isPlayers,
  winningTeam,
  isWaiting,
  isBusy,
  news,
  takesFocus,
  openedFrom,
}) => {
  const isUndecided = season.status === "active" && series.winner === null;
  const nextGame = isUndecided ? series.games.find((game) => finalScoreOf(game) === null) : null;
  const isSemi = isSemifinal(series.round);
  const titleId = `${series.round}-title`;

  const titleRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (takesFocus) focusIfLost(titleRef.current);
  }, [takesFocus]);

  // The buttons of a simulated game make way for its result.
  const simulatedId = React.useRef<string | null>(null);
  React.useEffect(() => {
    const game = series.games.find(({ id }) => id === simulatedId.current);
    if (!game || finalScoreOf(game) === null) return;
    simulatedId.current = null;
    focusIfLost(document.getElementById(resultId(game.id)));
  }, [series.games]);

  const boxScoreState: GameBreakdownLocationState | null = openedFrom ? { openedFrom } : null;

  return (
    <Card aria-labelledby={titleId} data-testid={`${series.round}-card`}>
      <CardTitle id={titleId} ref={titleRef} tabIndex={-1}>
        {SERIES_TITLE[series.round]}
      </CardTitle>
      <Standing role="status">{seriesStanding(series, (id) => namesOf(id).full)}</Standing>
      {news && <Standing>{news}</Standing>}
      <Games>
        {series.games.map((game) => {
          const away = namesOf(game.awaySeasonTeamId);
          const home = namesOf(game.homeSeasonTeamId);
          const name = `Game ${playoffGameOf(game)?.number}`;
          const score = finalScoreOf(game);
          return (
            <Game key={game.id}>
              {score ? (
                <GameResultLink
                  id={resultId(game.id)}
                  to={gameBreakdownPath(season.id, game.id)}
                  state={boxScoreState}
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
              {game === nextGame && isWaiting && (
                <Waiting>Comes after today&rsquo;s game of the other semifinal.</Waiting>
              )}
              {game === nextGame && !isWaiting && (
                <NextGame
                  game={game}
                  away={away}
                  home={home}
                  isSemi={isSemi}
                  isBusy={isBusy}
                  onSimulate={(id) => {
                    simulatedId.current = id;
                  }}
                  isPlayers={isPlayers(game.homeSeasonTeamId) || isPlayers(game.awaySeasonTeamId)}
                />
              )}
            </Game>
          );
        })}
        {isUndecided &&
          gamesIfNeeded(series).map(({ number, home, away }) => (
            <Game key={number}>
              <GameLine>
                <GameName>Game {number}</GameName>
                <span>
                  <TeamName names={namesOf(away)} /> @ <TeamName names={namesOf(home)} />, if needed
                </span>
              </GameLine>
            </Game>
          ))}
      </Games>
      {winningTeam && !isSemi && (
        <FinalMvp gameIds={series.games.map(({ id }) => id)} winner={winningTeam} />
      )}
    </Card>
  );
};

export default SeriesCard;
