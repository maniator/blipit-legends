import * as React from "react";

import {
  DividerTd,
  Table,
  Td,
  TeamFullLabel,
  TeamMobileLabel,
  TeamTd,
  TeamTh,
  Th,
} from "@feat/gameplay/components/LineScore/styles";
import type { GameBreakdown } from "@feat/leagues/storage/gameBreakdown";

import { LineScoreScroller } from "./styles";

const AWAY = 0;
const HOME = 1;

type Props = { teams: GameBreakdown["teams"]; lineScore: [number[], number[]] };

/** Runs by inning. An x marks a last half inning that the home team didn't need. */
const BoxLineScore: React.FunctionComponent<Props> = ({ teams, lineScore }) => {
  const innings = lineScore[AWAY].length;
  const homeRunsBeforeLast = lineScore[HOME].slice(0, -1).reduce((sum, runs) => sum + runs, 0);
  const isLastHalfUnplayed = homeRunsBeforeLast > teams[AWAY].runs;
  const cellOf = (side: 0 | 1, index: number) =>
    side === HOME && index === innings - 1 && isLastHalfUnplayed ? "x" : lineScore[side][index];

  return (
    <LineScoreScroller data-testid="box-line-score">
      <Table aria-label="Runs by inning">
        <thead>
          <tr>
            <TeamTh scope="col">Team</TeamTh>
            {lineScore[AWAY].map((_, index) => (
              <Th key={index} scope="col">
                {index + 1}
              </Th>
            ))}
            <DividerTd as="th" aria-hidden="true" />
            <Th scope="col" $accent aria-label="Runs">
              R
            </Th>
            <Th scope="col" $accent aria-label="Hits">
              H
            </Th>
          </tr>
        </thead>
        <tbody>
          {([AWAY, HOME] as const).map((side) => (
            <tr key={side}>
              <TeamTd title={teams[side].names.full}>
                <TeamMobileLabel>{teams[side].names.short}</TeamMobileLabel>
                <TeamFullLabel>{teams[side].names.full}</TeamFullLabel>
              </TeamTd>
              {lineScore[AWAY].map((_, index) => (
                <Td key={index}>{cellOf(side, index)}</Td>
              ))}
              <DividerTd aria-hidden="true" />
              <Td $accent>{teams[side].runs}</Td>
              <Td $accent>{teams[side].hits ?? "—"}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </LineScoreScroller>
  );
};

export default BoxLineScore;
