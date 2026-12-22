/** A player's card, and the games behind its numbers. Shared by the career and the league page. */
import * as React from "react";

import { cardFact } from "@blipit/league";
import CareerCard, { type CardPlayer } from "@feat/careerStats/components/CareerCard";
import StatTable from "@feat/careerStats/components/CareerCard/StatTable";
import GamesPicker from "@feat/careerStats/components/GamesPicker";
import { useGameChoice } from "@feat/careerStats/hooks/useGameChoice";
import type { PlayerRecord } from "@feat/careerStats/hooks/usePlayerRecord";
import { battingTotals, cardRows, pitchingTotals } from "@feat/careerStats/utils/cardRows";
import { ALL_GAMES, allParts, hasChoice } from "@feat/careerStats/utils/gameChoices";
import {
  BATTING_COLUMNS,
  PITCHING_COLUMNS,
  type PitchingTotals,
} from "@feat/careerStats/utils/statColumns";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { useTeamDisplayNames } from "@shared/hooks/useTeamDisplayNames";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

import GameLog from "./GameLog";
import { GamesStatus, SectionLabel, TabBar, TabBtn } from "./styles";
import { formatDate } from "./usePlayerCareerData";

type Props = {
  player: CardPlayer;
  team: TeamWithLogo | null | undefined;
  record: PlayerRecord;
  /** The games that are picked at first. */
  defaultChoice?: string;
  /** Names that go before the stored teams, by team ID. A season knows teams that were deleted. */
  teamNames?: ReadonlyMap<string, string>;
};

const countOf = (count: number): string => (count === 1 ? "1 game" : `${count} games`);

/** Of the finished seasons. An active one can still change, and an abandoned one has no end. */
const factOf = (
  { batting, pitching, parts, teamGameCounts }: PlayerRecord,
  teamName: (id: string) => string,
): string | null =>
  cardFact({
    batting,
    pitching,
    teamName,
    careerGameIds: new Set(parts.league?.games.map(({ id }) => id)),
    seasons: parts.leagues
      .flatMap(({ seasons }) => seasons)
      .filter(({ season }) => season.status === "complete")
      .sort((a, b) => a.season.createdAt - b.season.createdAt)
      .map(({ season, fullName, games, isChampion }) => ({
        name: fullName,
        isChampion,
        gameIds: new Set(games.map(({ id }) => id)),
        teamGames: teamGameCounts.get(season.id) ?? games.length,
      })),
  });

const PlayerRecordView: React.FunctionComponent<Props> = ({
  player,
  team,
  record,
  defaultChoice = ALL_GAMES,
  teamNames,
}) => {
  const { batting, pitching, parts } = record;
  const { chosen, choose } = useGameChoice(parts, defaultChoice);
  const storedNames = useTeamDisplayNames(
    [...batting, ...pitching].map(({ opponentTeamId }) => opponentTeamId),
  );
  const nameOf = (id: string) => teamNames?.get(id) ?? storedNames.get(id) ?? "Unknown Team";

  // Someone who does both starts with the side that is their job.
  const [picked, setPicked] = React.useState<"batting" | "pitching" | null>(null);
  const hasBoth = batting.length > 0 && pitching.length > 0;
  const mainSide = player.role === "pitcher" ? "pitching" : "batting";
  const onlySide = pitching.length > 0 ? "pitching" : batting.length > 0 ? "batting" : mainSide;
  const side = hasBoth ? (picked ?? mainSide) : onlySide;

  const chosenIds = new Set(chosen.games.map(({ id }) => id));
  const isChosen = ({ gameId }: { gameId: string }) => chosenIds.has(gameId);
  const isOneSeason = chosen.key.startsWith("season:");
  const days = new Map(chosen.games.map(({ id, gameDay }) => [id, (gameDay ?? 0) + 1]));
  const log = {
    whenLabel: isOneSeason ? "Day" : "Date",
    whenOf: ({ gameId, createdAt }: BatterGameStatRecord | PitcherGameStatRecord) =>
      isOneSeason ? days.get(gameId)! : formatDate(createdAt),
    opponentOf: ({ opponentTeamId }: { opponentTeamId: string }) => nameOf(opponentTeamId),
  };
  const logged =
    side === "batting" ? batting.filter(isChosen).length : pitching.filter(isChosen).length;

  const battingRows = cardRows({ parts, lines: batting, totalsOf: battingTotals });
  const pitchingRows = cardRows({ parts, lines: pitching, totalsOf: pitchingTotals });
  const allPitchingRows = [
    ...pitchingRows.leagues.flatMap(({ rows }) => rows),
    ...(pitchingRows.older ? [pitchingRows.older] : []),
    ...pitchingRows.others,
  ];
  // Exhibitions and older league games don't say who won and lost them.
  const hasDecisions = allPitchingRows.some(({ totals }) => totals.decisions !== undefined);
  const pitchingColumns = PITCHING_COLUMNS.filter(({ short }) => short !== "W-L" || hasDecisions);
  const isDefaultEmpty =
    defaultChoice !== ALL_GAMES && !allParts(parts).some(({ key }) => key === defaultChoice);
  const hasStats = batting.length > 0 || pitching.length > 0;

  const tabOf = (tab: "batting" | "pitching", label: string) => (
    <TabBtn
      type="button"
      $active={side === tab}
      aria-pressed={side === tab}
      onClick={() => setPicked(tab)}
    >
      {label}
    </TabBtn>
  );

  return (
    <>
      {hasBoth && (
        <TabBar role="group" aria-label="Batting or pitching">
          {tabOf("batting", "Batting")}
          {tabOf("pitching", "Pitching")}
        </TabBar>
      )}
      <CareerCard
        player={player}
        team={team}
        fact={factOf(record, nameOf)}
        message={hasStats ? undefined : "No games yet. The first line goes here after a game."}
      >
        {hasStats && side === "batting" && (
          <StatTable
            caption="Batting by season"
            columns={BATTING_COLUMNS}
            rows={battingRows}
            chosenKey={chosen.key}
            onChoose={choose}
          />
        )}
        {hasStats && side === "pitching" && (
          <StatTable<PitchingTotals>
            caption="Pitching by season"
            columns={pitchingColumns}
            rows={pitchingRows}
            chosenKey={chosen.key}
            onChoose={choose}
          />
        )}
      </CareerCard>

      {hasStats && (
        <section aria-label="Games">
          <SectionLabel>Game log</SectionLabel>
          {hasChoice(parts) && <GamesPicker parts={parts} chosen={chosen} onChoose={choose} />}
          <GamesStatus role="status">
            {isDefaultEmpty && "No regular-season games this season. "}
            {chosen.fullName}: {logged === 0 ? "no games yet" : countOf(logged)}
          </GamesStatus>
          {logged > 0 && side === "batting" && (
            <GameLog
              key={chosen.key}
              lines={batting
                .filter(isChosen)
                .map((line) => ({ ...line, ...line.batting, gamesPlayed: 1 }))}
              columns={BATTING_COLUMNS.slice(1)}
              {...log}
            />
          )}
          {logged > 0 && side === "pitching" && (
            <GameLog
              key={chosen.key}
              lines={pitching.filter(isChosen).map((line) => ({ ...line, gamesPlayed: 1 }))}
              columns={PITCHING_COLUMNS.filter(({ short }) => short !== "G" && short !== "W-L")}
              {...log}
            />
          )}
        </section>
      )}
    </>
  );
};

export default PlayerRecordView;
