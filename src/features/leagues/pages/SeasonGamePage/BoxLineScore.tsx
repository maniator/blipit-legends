import * as React from "react";

import { DividerTd, Table, Td, Th } from "@feat/gameplay/components/LineScore/styles";
import TeamName from "@feat/leagues/components/TeamName";
import type { GameBreakdown } from "@feat/leagues/storage/gameBreakdown";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { isLastHalfUnplayed, UNPLAYED_HALF } from "@shared/utils/stats/unplayedHalf";

import { LineScoreScroller, LineScoreTeamTd, LineScoreTeamTh } from "./styles";

const AWAY = 0;
const HOME = 1;

type Props = { teams: GameBreakdown["teams"]; lineScore: [number[], number[]] };

/** Runs by inning. An X marks a last half inning that the home team didn't need. */
const BoxLineScore: React.FunctionComponent<Props> = ({ teams, lineScore }) => {
  const innings = lineScore[AWAY].length;
  const isUnplayed = isLastHalfUnplayed({
    awayRuns: teams[AWAY].runs,
    homeRuns: teams[HOME].runs,
    homeRunsInLast: lineScore[HOME][innings - 1] ?? 0,
  });
  const hasErrors = teams.every(({ errors }) => errors !== null);
  const cellOf = (side: 0 | 1, index: number) =>
    side === HOME && index === innings - 1 && isUnplayed ? UNPLAYED_HALF : lineScore[side][index];

  return (
    <LineScoreScroller data-testid="box-line-score">
      <Table aria-label="Runs by inning">
        <thead>
          <tr>
            <LineScoreTeamTh scope="col">Team</LineScoreTeamTh>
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
            {hasErrors && (
              <Th scope="col" $accent aria-label="Errors">
                E
              </Th>
            )}
          </tr>
        </thead>
        <tbody>
          {([AWAY, HOME] as const).map((side) => (
            <tr key={side}>
              <LineScoreTeamTd title={teams[side].names.full}>
                <TeamLogo team={teams[side].logo} size={20} gap />
                <TeamName names={teams[side].names} />
              </LineScoreTeamTd>
              {lineScore[AWAY].map((_, index) => (
                <Td key={index}>{cellOf(side, index)}</Td>
              ))}
              <DividerTd aria-hidden="true" />
              <Td $accent>{teams[side].runs}</Td>
              <Td $accent>{teams[side].hits ?? "—"}</Td>
              {hasErrors && <Td $accent>{teams[side].errors}</Td>}
            </tr>
          ))}
        </tbody>
      </Table>
    </LineScoreScroller>
  );
};

export default BoxLineScore;
