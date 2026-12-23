import * as React from "react";

import type { StatColumn } from "@feat/careerStats/utils/statColumns";

import { MoreButton, StatsTable, TableWrapper, Td, Th } from "./styles";

/** Games that show before "Show all games". */
const LATEST_GAMES = 5;

type Props<Line> = {
  /** Oldest first. */
  lines: Line[];
  columns: StatColumn<Line>[];
  /** "Day" within a season, otherwise "Date". */
  whenLabel: string;
  whenOf: (line: Line) => string | number;
  opponentOf: (line: Line) => string;
};

/** A player's games one by one, the latest first. */
const GameLog = <Line extends { id: string }>({
  lines,
  columns,
  whenLabel,
  whenOf,
  opponentOf,
}: Props<Line>): React.ReactElement => {
  const [isOpen, setIsOpen] = React.useState(false);
  const newestFirst = [...lines].reverse();
  const canHide = lines.length > LATEST_GAMES;
  const shown = isOpen ? newestFirst : newestFirst.slice(0, LATEST_GAMES);
  return (
    <>
      <TableWrapper role="region" aria-label="Game log" tabIndex={0}>
        <StatsTable aria-label="Game log">
          <thead>
            <tr>
              <Th scope="col">{whenLabel}</Th>
              <Th scope="col">Opponent</Th>
              {columns.map(({ short, name }) => (
                <Th key={short} scope="col" aria-label={name} title={name}>
                  {short}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((line) => (
              <tr key={line.id}>
                <Td>{whenOf(line)}</Td>
                <Td as="th" scope="row" style={{ textAlign: "left", fontWeight: "inherit" }}>
                  {opponentOf(line)}
                </Td>
                {columns.map(({ short, value }) => (
                  <Td key={short}>{value(line)}</Td>
                ))}
              </tr>
            ))}
          </tbody>
        </StatsTable>
      </TableWrapper>
      {canHide && (
        <MoreButton type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? "Show only the latest games" : `Show all ${lines.length} games`}
        </MoreButton>
      )}
    </>
  );
};

export default GameLog;
