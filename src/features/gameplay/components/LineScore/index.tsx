import * as React from "react";

import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { describeConditions } from "@feat/gameplay/context/ballInPlay";
import { useGameContext } from "@feat/gameplay/context/index";
import { readingText } from "@feat/gameplay/context/pitchLocation";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { Hit } from "@shared/constants/hitTypes";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { isLastHalfUnplayed, UNPLAYED_HALF } from "@shared/utils/stats/unplayedHalf";

import {
  BsoGroup,
  BsoRow,
  DividerTd,
  Dot,
  ExtraInningsBanner,
  GameOverBanner,
  LastPitch,
  SrOnly,
  Table,
  Td,
  TeamFullLabel,
  TeamMobileLabel,
  TeamTd,
  TeamTh,
  Th,
  WeatherLine,
  Wrapper,
} from "./styles";

/** Returns the run display for a given team/inning cell. */
function getCellValue(
  team: 0 | 1,
  n: number,
  inning: number,
  atBat: 0 | 1,
  gameOver: boolean,
  inningRuns: [number[], number[]],
): string | number {
  const hasStarted =
    team === 0
      ? n <= inning
      : n < inning || (n === inning && atBat === 1) || (n === inning && gameOver);
  if (!hasStarted) return "-";
  return inningRuns[team][n - 1] ?? 0;
}

type Props = {
  /** Leaves out the count, where the picture already shows it. */
  tableOnly?: boolean;
};

const LineScore: React.FunctionComponent<Props> = ({ tableOnly = false }) => {
  const {
    teams,
    teamLabels,
    score,
    inning,
    atBat,
    gameOver,
    inningRuns,
    playLog,
    balls,
    strikes,
    outs,
    errorLog,
    weather,
    timeOfDay,
    atBatPitches,
  } = useGameContext();
  const awayTeamDoc = useTeamWithRoster(teams[0]);
  const homeTeamDoc = useTeamWithRoster(teams[1]);
  const teamDocs = [awayTeamDoc, homeTeamDoc] as const;

  /**
   * Returns the full display name for a team. Always sourced from the DB-fetched doc.
   * `teamLabels` from state is used first (set at game-start and on save restore).
   * Falls back to the doc name while state is being hydrated.
   */
  const fullLabel = (team: 0 | 1): string => {
    const label = teamLabels[team];
    if (label && !label.startsWith("ct_")) return label;
    const doc = teamDocs[team];
    if (doc) return customTeamToDisplayName(doc);
    return "Unknown Team";
  };

  /** Returns the compact abbreviation for a team — always from the DB doc. */
  const compactLabel = (team: 0 | 1): string => {
    const doc = teamDocs[team];
    if (!doc) {
      const label = teamLabels[team];
      if (label && !label.startsWith("ct_")) return label.trim().toUpperCase().slice(0, 3) || "???";
      return "???";
    }
    if (doc.abbreviation) return doc.abbreviation;
    return doc.name.trim().toUpperCase().slice(0, 3) || "???";
  };

  const isUnplayed =
    gameOver &&
    atBat === 1 &&
    isLastHalfUnplayed({
      awayRuns: score[0],
      homeRuns: score[1],
      homeRunsByInning: inningRuns[1],
      innings: inning,
    });
  const displayInnings = gameOver && atBat === 0 ? inning - 1 : inning;
  const totalInnings = Math.max(9, displayInnings);
  const inningCols = Array.from({ length: totalInnings }, (_, i) => i + 1);
  const hits = (team: 0 | 1) =>
    playLog.filter((e) => e.team === team && e.event !== Hit.Walk).length;
  const errors = (team: 0 | 1) => errorLog.filter((e) => e.team === team).length;
  const reading = atBatPitches?.at(-1)?.reading;
  const lastPitch = reading && !gameOver ? readingText(reading) : null;
  const situation = `Count: ${balls} ball${balls !== 1 ? "s" : ""}, ${strikes} strike${strikes !== 1 ? "s" : ""}, ${outs} out${outs !== 1 ? "s" : ""}`;
  const countText = lastPitch ? `${situation}. Last pitch: ${lastPitch}` : situation;

  const table = (
    <Table aria-label="Runs by inning">
      <thead>
        <tr>
          <TeamTh>Team</TeamTh>
          {inningCols.map((n) => (
            <Th key={n} $accent={n === inning}>
              {n}
            </Th>
          ))}
          <DividerTd as="th" />
          <Th $accent>R</Th>
          <Th $accent>H</Th>
          <Th $accent aria-label="Errors">
            E
          </Th>
        </tr>
      </thead>
      <tbody>
        {([0, 1] as const).map((team) => (
          <tr key={team}>
            <TeamTd $active={atBat === team} title={fullLabel(team)}>
              <TeamLogo team={teamDocs[team]} size={20} gap />
              <TeamMobileLabel>{compactLabel(team)}</TeamMobileLabel>
              <TeamFullLabel>{fullLabel(team)}</TeamFullLabel>
            </TeamTd>
            {inningCols.map((n) => {
              const val =
                isUnplayed && team === 1 && n === inning
                  ? UNPLAYED_HALF
                  : getCellValue(team, n, inning, atBat as 0 | 1, gameOver, inningRuns);
              return (
                <Td key={n} $active={n === inning && atBat === team} $dim={val === "-"}>
                  {val}
                </Td>
              );
            })}
            <DividerTd />
            <Td $accent>{score[team]}</Td>
            <Td $accent>{hits(team)}</Td>
            <Td $accent>{errors(team)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
  const weatherLine = weather && (
    <WeatherLine data-testid="weather">{describeConditions(weather, timeOfDay)}</WeatherLine>
  );
  if (tableOnly) {
    return (
      <Wrapper data-testid="score-table">
        {table}
        {weatherLine}
      </Wrapper>
    );
  }

  return (
    <Wrapper data-testid="scoreboard">
      {table}
      <BsoRow role="status" aria-live="polite" aria-atomic="true" aria-label={countText}>
        <SrOnly>{countText}</SrOnly>
        <BsoGroup>
          B
          {[0, 1, 2].map((i) => (
            <Dot key={i} $on={i < balls} $type="ball" />
          ))}
        </BsoGroup>
        <BsoGroup>
          S
          {[0, 1].map((i) => (
            <Dot key={i} $on={i < strikes} $type="strike" />
          ))}
        </BsoGroup>
        <BsoGroup>
          O
          {[0, 1].map((i) => (
            <Dot key={i} $on={i < outs} $type="out" />
          ))}
        </BsoGroup>
        {lastPitch && (
          <LastPitch aria-hidden="true" data-testid="last-pitch">
            {lastPitch}
          </LastPitch>
        )}
        {inning > 9 && !gameOver && <ExtraInningsBanner>EXTRA INNINGS</ExtraInningsBanner>}
        {gameOver && <GameOverBanner data-testid="game-over-banner">FINAL</GameOverBanner>}
      </BsoRow>
      {weatherLine}
    </Wrapper>
  );
};

export default LineScore;
