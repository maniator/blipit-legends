/**
 * The final on the season page: how it stands, its games, and how to play the next one. Nothing
 * else plays a final, so that nobody skips it by accident.
 */
import * as React from "react";

import { finalGameNumber, type FinalSeries } from "@blipit/league";
import { simulateGame } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import TeamName from "@feat/leagues/components/TeamName";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { finalScoreOf } from "@feat/leagues/storage/gameBreakdown";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { finalStanding } from "@feat/leagues/utils/finalStanding";
import {
  type GameBreakdownLocationState,
  gameBreakdownPath,
} from "@feat/leagues/utils/gameBreakdownPath";
import { mayReplayLeftGame } from "@feat/leagues/utils/leftGames";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import { simulationProblem } from "@feat/leagues/utils/simulationProblem";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import Icon from "@shared/components/Icon";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { useNavigate } from "react-router";

import type { LeagueGameLocationState } from "@storage/types";

import FinalMvp from "./FinalMvp";
import {
  ActionButton,
  Actions,
  Arrow,
  Card,
  CardHeader,
  CardTitle,
  Game,
  GameLine,
  GameName,
  GameResultLink,
  Games,
  LeftGame,
  Opponents,
  Problem,
  Standing,
} from "./styles";

type Props = {
  season: SeasonRecord;
  seasonTeams: SeasonTeamRecord[];
  series: FinalSeries;
  /** Whether the card takes the place of the button that the player just pressed. */
  takesFocus?: boolean;
  /** What the Back button of a box score says. Left out, it leads to this season's page. */
  openedFrom?: string;
};

const UNKNOWN: SeasonTeamNames = { full: "Unknown team", short: "?" };

const resultId = (gameId: string) => `result-${gameId}`;

const focusIfLost = (element: HTMLElement | null) => {
  const { activeElement, body } = document;
  if (!activeElement || activeElement === body) element?.focus({ preventScroll: true });
};

type NextGameProps = {
  game: SeasonGameRecord;
  away: SeasonTeamNames;
  home: SeasonTeamNames;
  /** Whether the player's own team is in it. */
  isPlayers: boolean;
  onSimulate: (gameId: string) => void;
};

const NextGame: React.FunctionComponent<NextGameProps> = ({
  game,
  away,
  home,
  isPlayers,
  onSimulate,
}) => {
  const navigate = useNavigate();
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const kept = keptLeagueGame(game.id);

  const open = (choice: "manage" | "watch") => {
    const state: LeagueGameLocationState = { choice };
    navigate(leagueGamePath(game.id), { state });
  };

  const maySimulate = () =>
    isPlayers && !kept
      ? window.confirm(
          `Simulate game ${finalGameNumber(game)} of the final? You won't manage your team, and it can't be played again.`,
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
            disabled={isSimulating}
            data-testid="play-final-game"
          >
            <Icon name="play" />{" "}
            {kept?.choice === "manage" ? "Continue in Manager Mode" : "Play in Manager Mode"}
          </ActionButton>
        )}
        <ActionButton
          type="button"
          $primary={!isPlayers}
          onClick={() => open("watch")}
          disabled={isSimulating}
          data-testid="watch-final-game"
        >
          <Icon name="watch" /> {kept?.choice === "watch" ? "Continue watching" : "Watch"}
        </ActionButton>
        <ActionButton
          type="button"
          $primary={false}
          onClick={() => void simulate()}
          disabled={isSimulating}
          aria-busy={isSimulating}
          data-testid="simulate-final-game"
        >
          {!isSimulating && <Icon name="skip" />} {isSimulating ? "Simulating…" : "Simulate"}
        </ActionButton>
      </Actions>
      {problem && <Problem role="alert">{problem}</Problem>}
    </>
  );
};

const FinalCard: React.FunctionComponent<Props> = ({
  season,
  seasonTeams,
  series,
  takesFocus = false,
  openedFrom,
}) => {
  const teamById = new Map(seasonTeams.map((team) => [team.id, team]));
  const logos = useSeasonLogos(seasonTeams);
  const namesOf = (id: string) => {
    const team = teamById.get(id);
    return team ? seasonTeamNames(team) : UNKNOWN;
  };
  const isPlayers = (id: string) =>
    season.userCustomTeamId != null && teamById.get(id)?.customTeamId === season.userCustomTeamId;

  const nextGame =
    season.status === "active" ? series.games.find((game) => finalScoreOf(game) === null) : null;
  const isUndecided = season.status === "active" && series.winner === null;
  const playersTeam = seasonTeams.find(({ id }) => isPlayers(id));
  const hasMissedOut =
    playersTeam !== undefined && ![series.firstPlace, series.secondPlace].includes(playersTeam.id);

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

  const winner = series.winner && teamById.get(series.winner);

  const boxScoreState: GameBreakdownLocationState | null = openedFrom ? { openedFrom } : null;

  return (
    <Card aria-labelledby="final-title" data-testid="final-card">
      <CardHeader>
        <CardTitle id="final-title" ref={titleRef} tabIndex={-1}>
          The final
        </CardTitle>
        <Opponents aria-hidden="true">
          <TeamLogo team={logos.get(series.firstPlace)} size={40} /> vs{" "}
          <TeamLogo team={logos.get(series.secondPlace)} size={40} />
        </Opponents>
      </CardHeader>
      <Standing role="status">{finalStanding(series, (id) => namesOf(id).full)}</Standing>
      {isUndecided && hasMissedOut && (
        <Standing>
          Your {namesOf(playersTeam.id).full} missed the final. Watch or simulate it to finish the
          season.
        </Standing>
      )}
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
              {game === nextGame && (
                <NextGame
                  game={game}
                  away={away}
                  home={home}
                  onSimulate={(id) => {
                    simulatedId.current = id;
                  }}
                  isPlayers={isPlayers(game.homeSeasonTeamId) || isPlayers(game.awaySeasonTeamId)}
                />
              )}
            </Game>
          );
        })}
        {isUndecided && series.games.length === 2 && (
          <Game>
            <GameLine>
              <GameName>Game 3</GameName>
              <span>
                <TeamName names={namesOf(series.secondPlace)} /> @{" "}
                <TeamName names={namesOf(series.firstPlace)} />, if needed
              </span>
            </GameLine>
          </Game>
        )}
      </Games>
      {winner && <FinalMvp gameIds={series.games.map(({ id }) => id)} winner={winner} />}
    </Card>
  );
};

export default FinalCard;
