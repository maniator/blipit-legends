import * as React from "react";

import { TotalsRow } from "@feat/careerStats/styles";
import { formatIP } from "@feat/careerStats/utils/computePitcherGameStats";
import type { TeamBreakdown } from "@feat/leagues/storage/gameBreakdown";
import type { PitchersOfRecord } from "@feat/leagues/utils/pitchersOfRecord";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

import PlayerName from "./PlayerName";
import {
  BoxTable,
  HitNotes,
  NameTd,
  NameTh,
  NumberTd,
  NumberTh,
  PitcherMark,
  TeamHeading,
  TeamSection,
} from "./styles";

interface Column<Row> {
  label: string;
  name: string;
  valueOf: (row: Row) => number;
  /** How a value is written, when it isn't the plain number. */
  format?: (value: number) => string;
}

const BATTING_COLUMNS: Column<BatterGameStatRecord>[] = [
  { label: "AB", name: "At-bats", valueOf: ({ batting }) => batting.atBats },
  { label: "H", name: "Hits", valueOf: ({ batting }) => batting.hits },
  { label: "RBI", name: "Runs batted in", valueOf: ({ batting }) => batting.rbi },
  { label: "BB", name: "Walks", valueOf: ({ batting }) => batting.walks },
  { label: "K", name: "Strikeouts", valueOf: ({ batting }) => batting.strikeouts },
];

const PITCHING_COLUMNS: Column<PitcherGameStatRecord>[] = [
  { label: "IP", name: "Innings pitched", valueOf: (row) => row.outsPitched, format: formatIP },
  { label: "H", name: "Hits allowed", valueOf: (row) => row.hitsAllowed },
  { label: "R", name: "Runs allowed", valueOf: (row) => row.runsAllowed },
  { label: "ER", name: "Earned runs", valueOf: (row) => row.earnedRuns },
  { label: "BB", name: "Walks allowed", valueOf: (row) => row.walksAllowed },
  { label: "K", name: "Strikeouts", valueOf: (row) => row.strikeoutsRecorded },
];

const HIT_NOTES = [
  { label: "2B", hit: "doubles" },
  { label: "3B", hit: "triples" },
  { label: "HR", hit: "homers" },
  { label: "SF", hit: "sacFlies" },
] as const;

/** Who hit what beyond a single, as a newspaper prints it: "HR: Smith 2, Jones". */
const describeHits = (batters: BatterGameStatRecord[]) =>
  HIT_NOTES.flatMap(({ label, hit }) => {
    const hitters = batters
      .filter(({ batting }) => batting[hit] > 0)
      .map(({ nameAtGameTime, batting }) =>
        batting[hit] > 1 ? `${nameAtGameTime} ${batting[hit]}` : nameAtGameTime,
      );
    return hitters.length > 0 ? [{ label, text: hitters.join(", ") }] : [];
  });

type StatTableProps<Row> = {
  title: string;
  label: string;
  rows: Row[];
  columns: Column<Row>[];
  playerPath: (playerId: string) => string;
  markOf?: (row: Row) => string | null;
};

const StatTable = <Row extends { playerId: string; nameAtGameTime: string }>({
  title,
  label,
  rows,
  columns,
  playerPath,
  markOf,
}: StatTableProps<Row>) => {
  const write = ({ format = String }: Column<Row>, value: number) => format(value);
  return (
    <BoxTable aria-label={label}>
      <thead>
        <tr>
          <NameTh scope="col">{title}</NameTh>
          {columns.map((column) => (
            <NumberTh key={column.label} scope="col" aria-label={column.name}>
              {column.label}
            </NumberTh>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const mark = markOf?.(row);
          return (
            <tr key={row.playerId}>
              <NameTd>
                <PlayerName name={row.nameAtGameTime} path={playerPath(row.playerId)} />
                {mark && <PitcherMark> ({mark})</PitcherMark>}
              </NameTd>
              {columns.map((column) => (
                <NumberTd key={column.label}>{write(column, column.valueOf(row))}</NumberTd>
              ))}
            </tr>
          );
        })}
        <TotalsRow>
          <NameTd>Total</NameTd>
          {columns.map((column) => (
            <NumberTd key={column.label}>
              {write(
                column,
                rows.reduce((sum, row) => sum + column.valueOf(row), 0),
              )}
            </NumberTd>
          ))}
        </TotalsRow>
      </tbody>
    </BoxTable>
  );
};

/** What a pitcher gets in the box score: a win, loss, save, hold or blown save. */
export const pitcherMark = (
  { playerId, saves, holds, blownSaves }: PitcherGameStatRecord,
  ofRecord: PitchersOfRecord | null,
): string | null => {
  const marks = [
    playerId === ofRecord?.winnerId && "W",
    playerId === ofRecord?.loserId && "L",
    // The winning pitcher can't also get the save or a hold.
    playerId !== ofRecord?.winnerId && saves > 0 && "SV",
    playerId !== ofRecord?.winnerId && holds > 0 && "HLD",
    blownSaves > 0 && "BS",
  ].filter(Boolean);
  return marks.length > 0 ? marks.join(", ") : null;
};

type Props = {
  team: TeamBreakdown;
  pitchersOfRecord: PitchersOfRecord | null;
  playerPath: (playerId: string) => string;
};

const TeamBox: React.FunctionComponent<Props> = ({ team, pitchersOfRecord, playerPath }) => {
  const { batters, pitchers, names } = team;
  const hitNotes = describeHits(batters);
  return (
    <TeamSection aria-label={names.full}>
      <TeamHeading>{names.full}</TeamHeading>
      {batters.length > 0 && (
        <StatTable
          title="Batting"
          label={`${names.full} batting`}
          rows={batters}
          columns={BATTING_COLUMNS}
          playerPath={playerPath}
        />
      )}
      {hitNotes.length > 0 && (
        <HitNotes>
          {hitNotes.map(({ label, text }) => (
            <React.Fragment key={label}>
              <strong>{label}:</strong> {text}
              <br />
            </React.Fragment>
          ))}
        </HitNotes>
      )}
      {pitchers.length > 0 && (
        <StatTable
          title="Pitching"
          label={`${names.full} pitching`}
          rows={pitchers}
          columns={PITCHING_COLUMNS}
          playerPath={playerPath}
          markOf={(row) => pitcherMark(row, pitchersOfRecord)}
        />
      )}
    </TeamSection>
  );
};

export default TeamBox;
