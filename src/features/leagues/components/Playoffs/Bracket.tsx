import * as React from "react";

import type { PlayoffRound, PlayoffSeries } from "@blipit/league";
import TeamName from "@feat/leagues/components/TeamName";
import { ROUND_NAMES } from "@feat/leagues/utils/playoffNames";
import type { SeasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import {
  BracketBox,
  BracketGrid,
  BracketLeague,
  BracketTeam,
  BracketTeams,
  BracketTitle,
  ScreenReaderOnly,
  Seed,
  Wins,
} from "./styles";

type Props = {
  series: PlayoffSeries[];
  /** Whether each league has playoffs of its own before the final. */
  hasLeagues: boolean;
  namesOf: (seasonTeamId: string) => SeasonTeamNames;
  isPlayers: (seasonTeamId: string) => boolean;
};

interface Tree {
  name: string | null;
  semifinals: [PlayoffRound, PlayoffRound];
  final: PlayoffRound;
}

const ONE_LEAGUE: Tree[] = [{ name: null, semifinals: ["semi1", "semi2"], final: "final" }];
const TWO_LEAGUES: Tree[] = [
  { name: "East League", semifinals: ["east-semi1", "east-semi2"], final: "east-final" },
  { name: "West League", semifinals: ["west-semi1", "west-semi2"], final: "west-final" },
];

type BoxProps = Pick<Props, "namesOf" | "isPlayers"> & {
  round: PlayoffRound;
  one: PlayoffSeries | undefined;
  /** One level under the heading before it. */
  titleAs: "h3" | "h4";
  /** What stands there as long as a team isn't known, and its place as soon as it is. */
  slots: { id: string | null; from: string }[];
  placeOf?: (seasonTeamId: string) => number;
};

const Box: React.FunctionComponent<BoxProps> = ({
  round,
  one,
  titleAs,
  slots,
  placeOf,
  namesOf,
  isPlayers,
}) => {
  const teams = one
    ? [one.higherSeed, one.lowerSeed].map((id) => ({ id, from: "" }))
    : // As long as one series goes on, the next round knows only the winner of the other.
      slots;
  return (
    <BracketBox $column={round.includes("semi") ? 1 : 2}>
      <BracketTitle as={titleAs}>{ROUND_NAMES[round].title}</BracketTitle>
      <BracketTeams>
        {teams.map(({ id, from }) =>
          id === null ? (
            <BracketTeam key={from} $isWinner={false} $isOut>
              {from}
            </BracketTeam>
          ) : (
            <BracketTeam key={id} $isWinner={one?.winner === id} $isOut={one?.loser === id}>
              {placeOf && (
                <Seed>
                  <ScreenReaderOnly>Place </ScreenReaderOnly>
                  {placeOf(id)}
                </Seed>
              )}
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
};

/** Who meets whom, and how many games each team has won. */
const Bracket: React.FunctionComponent<Props> = ({ series, hasLeagues, ...rest }) => {
  const seriesOf = new Map(series.map((one) => [one.round, one]));
  const winnerOf = (round: PlayoffRound) => seriesOf.get(round)?.winner ?? null;
  const trees = hasLeagues ? TWO_LEAGUES : ONE_LEAGUE;

  return (
    <div data-testid="playoff-bracket">
      {trees.map(({ name, semifinals, final }) => {
        const [first, second] = semifinals.map((round) => seriesOf.get(round));
        const seeds = [first?.higherSeed, second?.higherSeed, second?.lowerSeed, first?.lowerSeed];
        const placeOf = (id: string) => seeds.indexOf(id) + 1;
        return (
          <React.Fragment key={final}>
            {name && <BracketLeague>{name}</BracketLeague>}
            <BracketGrid>
              {semifinals.map((round) => (
                <Box
                  key={round}
                  round={round}
                  one={seriesOf.get(round)}
                  titleAs={name ? "h4" : "h3"}
                  slots={[]}
                  placeOf={placeOf}
                  {...rest}
                />
              ))}
              <Box
                round={final}
                one={seriesOf.get(final)}
                titleAs={name ? "h4" : "h3"}
                slots={semifinals.map((round, i) => ({
                  id: winnerOf(round),
                  from: `Winner of semifinal ${i + 1}`,
                }))}
                placeOf={placeOf}
                {...rest}
              />
            </BracketGrid>
          </React.Fragment>
        );
      })}
      {hasLeagues && (
        <>
          <BracketLeague>For the title</BracketLeague>
          <Box
            round="final"
            one={seriesOf.get("final")}
            titleAs="h4"
            slots={trees.map(({ name, final }) => ({
              id: winnerOf(final),
              from: `Winner of the ${name}`,
            }))}
            {...rest}
          />
        </>
      )}
    </div>
  );
};

export default Bracket;
