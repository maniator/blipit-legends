import * as React from "react";

import type { PlayoffRound, PlayoffSeries } from "@blipit/league";
import TeamName from "@feat/leagues/components/TeamName";
import {
  leagueNameOf,
  roundNames,
  type SeasonLeagues,
  withThe,
} from "@feat/leagues/utils/playoffNames";
import type { SeasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";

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
  season: SeasonLeagues;
  series: PlayoffSeries[];
  /** Whether each league has playoffs of its own before the final. */
  hasLeagues: boolean;
  logos: ReadonlyMap<string, TeamWithLogo>;
  namesOf: (seasonTeamId: string) => SeasonTeamNames;
  isPlayers: (seasonTeamId: string) => boolean;
};

interface Tree {
  /** Its place among the season's leagues, or null when the season has only one. */
  league: 0 | 1 | null;
  semifinals: [PlayoffRound, PlayoffRound];
  final: PlayoffRound;
}

const ONE_LEAGUE: Tree[] = [{ league: null, semifinals: ["semi1", "semi2"], final: "final" }];
const TWO_LEAGUES: Tree[] = [
  { league: 0, semifinals: ["east-semi1", "east-semi2"], final: "east-final" },
  { league: 1, semifinals: ["west-semi1", "west-semi2"], final: "west-final" },
];

type BoxProps = Pick<Props, "logos" | "namesOf" | "isPlayers"> & {
  round: PlayoffRound;
  title: string;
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
  title,
  titleAs,
  slots,
  placeOf,
  logos,
  namesOf,
  isPlayers,
}) => {
  const teams = one
    ? [one.higherSeed, one.lowerSeed].map((id) => ({ id, from: "" }))
    : // As long as one series goes on, the next round knows only the winner of the other.
      slots;
  return (
    <BracketBox $column={round.includes("semi") ? 1 : 2}>
      <BracketTitle as={titleAs}>{title}</BracketTitle>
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
              <TeamLogo team={logos.get(id)} size={20} />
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
const Bracket: React.FunctionComponent<Props> = ({ season, series, hasLeagues, ...rest }) => {
  // Under the name of its league, a series doesn't need to repeat it.
  const leagueName = (league: Tree["league"]) => league !== null && leagueNameOf(season, league);
  const seriesOf = new Map(series.map((one) => [one.round, one]));
  const winnerOf = (round: PlayoffRound) => seriesOf.get(round)?.winner ?? null;
  const trees = hasLeagues ? TWO_LEAGUES : ONE_LEAGUE;

  return (
    <div data-testid="playoff-bracket">
      {trees.map(({ league, semifinals, final }) => {
        const name = leagueName(league);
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
                  title={`Semifinal ${round.slice(-1)}`}
                  one={seriesOf.get(round)}
                  titleAs={name ? "h4" : "h3"}
                  slots={[]}
                  placeOf={placeOf}
                  {...rest}
                />
              ))}
              <Box
                round={final}
                title={name ? "League final" : "The final"}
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
            title={roundNames(season, "final").title}
            one={seriesOf.get("final")}
            titleAs="h4"
            slots={trees.map(({ league, final }) => ({
              id: winnerOf(final),
              from: `Winner of ${withThe(leagueName(league) || "")}`,
            }))}
            {...rest}
          />
        </>
      )}
    </div>
  );
};

export default Bracket;
