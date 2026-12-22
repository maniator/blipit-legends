/** Batting tab panel for the PlayerCareerPage. */
import * as React from "react";

import { totalBattingByPlayer } from "@blipit/league";
import { useTeamDisplayNames } from "@shared/hooks/useTeamDisplayNames";

import type { BatterGameStatRecord } from "@storage/types";

import type { GameLogContext } from "./gameLogContext";
import { EmptyState, SectionLabel, StatsTable, TableWrapper, Td, Th, TotalsRow } from "./styles";
import { formatAVG, formatDate } from "./usePlayerCareerData";

type Props = GameLogContext & {
  battingRows: BatterGameStatRecord[];
};

const PlayerCareerBattingTab: React.FunctionComponent<Props> = ({
  battingRows,
  totalsLabel = "Career Totals",
  emptyText = "No batting data.",
  teamNames,
  gameDays,
}) => {
  const teamNameMap = useTeamDisplayNames(battingRows.map((r) => r.opponentTeamId));
  if (battingRows.length === 0) {
    return <EmptyState>{emptyText}</EmptyState>;
  }
  const [battingTotals] = totalBattingByPlayer(battingRows);

  return (
    <>
      <SectionLabel>{totalsLabel}</SectionLabel>
      <TableWrapper>
        <StatsTable $compact>
          <thead>
            <tr>
              <Th>G</Th>
              <Th>AB</Th>
              <Th>H</Th>
              <Th>2B</Th>
              <Th>3B</Th>
              <Th>HR</Th>
              <Th>BB</Th>
              <Th>K</Th>
              <Th>RBI</Th>
              <Th>AVG</Th>
            </tr>
          </thead>
          <tbody>
            <TotalsRow>
              <Td>{battingRows.length}</Td>
              <Td>{battingTotals.atBats}</Td>
              <Td>{battingTotals.hits}</Td>
              <Td>{battingTotals.doubles}</Td>
              <Td>{battingTotals.triples}</Td>
              <Td>{battingTotals.homers}</Td>
              <Td>{battingTotals.walks}</Td>
              <Td>{battingTotals.strikeouts}</Td>
              <Td>{battingTotals.rbi}</Td>
              <Td>{formatAVG(battingTotals.hits, battingTotals.atBats)}</Td>
            </TotalsRow>
          </tbody>
        </StatsTable>
      </TableWrapper>

      <SectionLabel style={{ marginTop: "24px" }}>Game Log</SectionLabel>
      <TableWrapper>
        <StatsTable>
          <thead>
            <tr>
              <Th>{gameDays ? "Day" : "Date"}</Th>
              <Th>Opponent</Th>
              <Th>G</Th>
              <Th>AB</Th>
              <Th>H</Th>
              <Th>2B</Th>
              <Th>3B</Th>
              <Th>HR</Th>
              <Th>BB</Th>
              <Th>K</Th>
              <Th>RBI</Th>
              <Th>AVG</Th>
            </tr>
          </thead>
          <tbody>
            {battingRows.map((row) => (
              <tr key={row.id}>
                <Td>{gameDays ? gameDays.get(row.gameId) : formatDate(row.createdAt)}</Td>
                <Td>
                  {teamNames?.get(row.opponentTeamId) ??
                    teamNameMap.get(row.opponentTeamId) ??
                    "Unknown Team"}
                </Td>
                <Td>1</Td>
                <Td>{row.batting.atBats}</Td>
                <Td>{row.batting.hits}</Td>
                <Td>{row.batting.doubles}</Td>
                <Td>{row.batting.triples}</Td>
                <Td>{row.batting.homers}</Td>
                <Td>{row.batting.walks}</Td>
                <Td>{row.batting.strikeouts}</Td>
                <Td>{row.batting.rbi}</Td>
                <Td>{formatAVG(row.batting.hits, row.batting.atBats)}</Td>
              </tr>
            ))}
          </tbody>
        </StatsTable>
      </TableWrapper>
    </>
  );
};

export default PlayerCareerBattingTab;
