/**
 * SeasonGamePage — /leagues/:seasonId/games/:seasonGameId
 *
 * The box score of a finished league game, opened from the season's schedule.
 */
import * as React from "react";

import { playoffGameOf } from "@blipit/league";
import { useReturnToSpot } from "@feat/leagues/hooks/useReturnToSpot";
import type {
  GameBreakdown,
  MissingPart,
  TeamBreakdown,
} from "@feat/leagues/storage/gameBreakdown";
import type { GameBreakdownLocationState } from "@feat/leagues/utils/gameBreakdownPath";
import { type SeasonPlayerLocationState, seasonPlayerPath } from "@feat/leagues/utils/leaguePaths";
import { isTheFinal } from "@feat/leagues/utils/playoffNames";
import EmptyState from "@shared/components/EmptyState";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { TIME_OF_DAY_LABELS } from "@shared/utils/timeOfDay";
import { useLocation, useNavigate, useParams } from "react-router";

import BoxLineScore from "./BoxLineScore";
import { FinalScore, GameMeta, MissingNote, PageTitle, PitcherResults } from "./styles";
import TeamBox from "./TeamBox";
import { type LoadedBreakdown, useGameBreakdown } from "./useGameBreakdown";

const REGULATION_INNINGS = 9;

const MISSING_NOTES: Record<MissingPart, string> = {
  "never-played":
    "This game was skipped before skipped games were really played. Only its score was made up and saved, so there are no innings or player stats to show.",
  forfeit: "One of the teams no longer existed, so this game was a 9–0 forfeit. Nobody played.",
  "line-score":
    "This is an older game. Its runs by inning weren't saved, so the winning and losing pitcher aren't known.",
  "player-stats": "This game's player stats weren't saved.",
};

const pitchersWithResults = ({ teams, pitchersOfRecord }: GameBreakdown) => {
  const pitchers = teams.flatMap((team) => team.pitchers);
  if (!pitchersOfRecord) return [];
  const nameOf = (id: string | undefined) =>
    pitchers.find(({ playerId }) => playerId === id)?.nameAtGameTime;
  const saver = pitchers.find(
    ({ playerId, saves }) => saves > 0 && playerId !== pitchersOfRecord.winnerId,
  );
  return [
    { result: "Win", name: nameOf(pitchersOfRecord.winnerId) },
    { result: "Loss", name: nameOf(pitchersOfRecord.loserId) },
    { result: "Save", name: saver?.nameAtGameTime },
  ].filter(({ name }) => name !== undefined);
};

/** The page with every game a player was in, also the ones their season page leaves out. */
const careerPath = ({ customTeamId }: TeamBreakdown, playerId: string) =>
  `/stats/${encodeURIComponent(customTeamId)}/players/${encodeURIComponent(playerId)}`;

type BreakdownProps = {
  breakdown: GameBreakdown;
  onOpenPlayer: (team: TeamBreakdown, playerId: string, rowId: string) => void;
};

const Breakdown: React.FunctionComponent<BreakdownProps> = ({ breakdown, onOpenPlayer }) => {
  const { teams, lineScore, innings, gameDay, timeOfDay, playoffGame, missing, pitchersOfRecord } =
    breakdown;
  const [away, home] = teams;
  const extraInnings = innings !== null && innings !== REGULATION_INNINGS ? ` (${innings})` : "";
  const results = pitchersWithResults(breakdown);
  return (
    <>
      <PageTitle>
        {away.names.full} @ {home.names.full}
      </PageTitle>
      <GameMeta>
        {playoffGame ? playoffGame.name : `Day ${gameDay + 1}`} · Final
        {extraInnings}
        {!missing.includes("forfeit") && ` · ${TIME_OF_DAY_LABELS[timeOfDay]} game`}
      </GameMeta>
      {lineScore ? (
        <BoxLineScore teams={teams} lineScore={lineScore} />
      ) : (
        <FinalScore data-testid="final-score">
          {away.names.short} {away.runs}, {home.names.short} {home.runs}
        </FinalScore>
      )}
      {results.length > 0 && (
        <PitcherResults data-testid="pitcher-results">
          {results.map(({ result, name }) => (
            <div key={result}>
              <dt>{result}:</dt>
              <dd>{name}</dd>
            </div>
          ))}
        </PitcherResults>
      )}
      {missing.map((part) => (
        <MissingNote key={part} data-testid={`missing-${part}`}>
          {MISSING_NOTES[part]}
        </MissingNote>
      ))}
      {teams.map(
        (team) =>
          team.batters.length + team.pitchers.length > 0 && (
            <TeamBox
              key={team.seasonTeamId}
              team={team}
              pitchersOfRecord={pitchersOfRecord}
              onOpenPlayer={(playerId, rowId) => onOpenPlayer(team, playerId, rowId)}
            />
          ),
      )}
    </>
  );
};

type ContentProps = Pick<BreakdownProps, "onOpenPlayer"> & { loaded: LoadedBreakdown };

const Content: React.FunctionComponent<ContentProps> = ({ loaded, onOpenPlayer }) => {
  switch (loaded.status) {
    case "loading":
      return <EmptyState title="Loading…" body="Loading the game." />;
    case "failed":
      return <EmptyState title="Couldn't open this game" body="Go back and try again." />;
    case "not-found":
      return (
        <EmptyState
          title="No result here"
          body="This game isn't finished, or it isn't on this device."
        />
      );
    case "ready":
      return <Breakdown breakdown={loaded.breakdown} onOpenPlayer={onOpenPlayer} />;
  }
};

const SeasonGamePage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const openedFrom = (useLocation().state as GameBreakdownLocationState)?.openedFrom;
  const { seasonId = "", seasonGameId = "" } = useParams<{
    seasonId: string;
    seasonGameId: string;
  }>();
  // The playoffs are on the season's own page.
  const round = playoffGameOf({ id: seasonGameId })?.round;
  const playoffs = round && (isTheFinal(round) ? "The final" : "The playoffs");
  const backLabel = openedFrom ?? playoffs ?? "Schedule";
  const loaded = useGameBreakdown(seasonGameId);

  const { pageRef, rememberSpot } = useReturnToSpot(loaded.status === "ready" ? 1 : 0);

  const openPlayer = (team: TeamBreakdown, playerId: string, rowId: string) => {
    rememberSpot(rowId);
    const playerState: SeasonPlayerLocationState = { openedFrom: "Box score" };
    if (team.playersWithSeasonPage.has(playerId)) {
      navigate(seasonPlayerPath(seasonId, team.seasonTeamId, playerId), { state: playerState });
    } else {
      navigate(careerPath(team, playerId));
    }
  };

  const goBack = () => {
    if (openedFrom) navigate(-1);
    else navigate(`/leagues/${encodeURIComponent(seasonId)}${playoffs ? "" : "/schedule"}`);
  };

  return (
    <PageContainer ref={pageRef} data-testid="season-game">
      <PageHeader>
        <BackBtn type="button" onClick={goBack} aria-label={`Back to ${backLabel}`}>
          ← {backLabel}
        </BackBtn>
      </PageHeader>
      <Content loaded={loaded} onOpenPlayer={openPlayer} />
    </PageContainer>
  );
};

export default SeasonGamePage;
