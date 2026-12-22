import * as React from "react";

import type { PlayoffRound, PlayoffSeries } from "@blipit/league";
import TeamName from "@feat/leagues/components/TeamName";
import { SERIES_TITLE } from "@feat/leagues/utils/playoffNames";
import type { SeasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import {
  BracketBox,
  BracketGrid,
  BracketTeam,
  BracketTeams,
  BracketTitle,
  ScreenReaderOnly,
  Seed,
  Wins,
} from "./styles";

type Props = {
  series: PlayoffSeries[];
  namesOf: (seasonTeamId: string) => SeasonTeamNames;
  isPlayers: (seasonTeamId: string) => boolean;
};

const ROUNDS: PlayoffRound[] = ["semi1", "semi2", "final"];

/** Who meets whom, and how many games each team has won. */
const Bracket: React.FunctionComponent<Props> = ({ series, namesOf, isPlayers }) => {
  const seriesOf = new Map(series.map((one) => [one.round, one]));
  const seeds = ["semi1", "semi2"].map((round) => seriesOf.get(round as PlayoffRound));
  const placeOf = (id: string): number =>
    [seeds[0]?.higherSeed, seeds[1]?.higherSeed, seeds[1]?.lowerSeed, seeds[0]?.lowerSeed].indexOf(
      id,
    ) + 1;

  return (
    <BracketGrid data-testid="playoff-bracket">
      {ROUNDS.map((round) => {
        const one = seriesOf.get(round);
        // As long as one semifinal goes on, the final knows only the winner of the other.
        const teamIds = one
          ? [one.higherSeed, one.lowerSeed]
          : seeds.map((semifinal) => semifinal?.winner ?? null);
        return (
          <BracketBox key={round} $round={round}>
            <BracketTitle>{SERIES_TITLE[round]}</BracketTitle>
            <BracketTeams>
              {teamIds.map((id, i) =>
                id === null ? (
                  <BracketTeam key={i} $isWinner={false} $isOut>
                    Winner of semifinal {i + 1}
                  </BracketTeam>
                ) : (
                  <BracketTeam key={id} $isWinner={one?.winner === id} $isOut={one?.loser === id}>
                    <Seed>
                      <ScreenReaderOnly>Place </ScreenReaderOnly>
                      {placeOf(id)}
                    </Seed>
                    <span>
                      <TeamName names={namesOf(id)} />
                      {isPlayers(id) && " (you)"}
                    </span>
                    {one && (
                      <Wins>
                        {one.wins[id]}
                        <ScreenReaderOnly> won</ScreenReaderOnly>
                      </Wins>
                    )}
                  </BracketTeam>
                ),
              )}
            </BracketTeams>
          </BracketBox>
        );
      })}
    </BracketGrid>
  );
};

export default Bracket;
