/**
 * SeasonGamePage — /leagues/:seasonId/games/:seasonGameId
 *
 * The box score of a finished league game, opened from the season's schedule.
 */
import * as React from "react";

import { isPlayoffGame } from "@blipit/league";
import { useReturnToSpot } from "@feat/leagues/hooks/useReturnToSpot";
import type {
  GameBreakdown,
  MissingPart,
  TeamBreakdown,
} from "@feat/leagues/storage/gameBreakdown";
import type { GameBreakdownLocationState } from "@feat/leagues/utils/gameBreakdownPath";
import EmptyState from "@shared/components/EmptyState";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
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

const playerPath = ({ customTeamId }: TeamBreakdown, playerId: string) =>
  `/stats/${encodeURIComponent(customTeamId)}/players/${encodeURIComponent(playerId)}`;

type BreakdownProps = {
  breakdown: GameBreakdown;
  onOpenPlayer: (path: string, rowId: string) => void;
};

const Breakdown: React.FunctionComponent<BreakdownProps> = ({ breakdown, onOpenPlayer }) => {
  const { teams, lineScore, innings, gameDay, finalGame, missing, pitchersOfRecord } = breakdown;
  const [away, home] = teams;
  const extraInnings = innings !== null && innings !== REGULATION_INNINGS ? ` (${innings})` : "";
  const results = pitchersWithResults(breakdown);
  return (
    <>
      <PageTitle>
        {away.names.full} @ {home.names.full}
      </PageTitle>
      <GameMeta>
        {finalGame === null ? `Day ${gameDay + 1}` : `League final, game ${finalGame}`} · Final
        {extraInnings}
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
              key={team.customTeamId}
              team={team}
              pitchersOfRecord={pitchersOfRecord}
              onOpenPlayer={(playerId, rowId) => onOpenPlayer(playerPath(team, playerId), rowId)}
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
  const { state } = useLocation();
  const { seasonId = "", seasonGameId = "" } = useParams<{
    seasonId: string;
    seasonGameId: string;
  }>();
  const loaded = useGameBreakdown(seasonGameId);

  const { pageRef, rememberSpot } = useReturnToSpot(loaded.status === "ready" ? 1 : 0);

  const openPlayer = (path: string, rowId: string) => {
    rememberSpot(rowId);
    navigate(path);
  };

  const { fromSchedule } = (state ?? {}) as GameBreakdownLocationState;
  // The final is on the season's own page.
  const leadsToFinal = !fromSchedule && isPlayoffGame({ id: seasonGameId });
  const goBack = () => {
    if (fromSchedule) navigate(-1);
    else navigate(`/leagues/${encodeURIComponent(seasonId)}${leadsToFinal ? "" : "/schedule"}`);
  };

  return (
    <PageContainer ref={pageRef} data-testid="season-game">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={goBack}
          aria-label={leadsToFinal ? "Back to the final" : "Back to schedule"}
        >
          {leadsToFinal ? "← The final" : "← Schedule"}
        </BackBtn>
      </PageHeader>
      <Content loaded={loaded} onOpenPlayer={openPlayer} />
    </PageContainer>
  );
};

export default SeasonGamePage;
