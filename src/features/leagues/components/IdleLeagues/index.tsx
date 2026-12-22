import * as React from "react";

import { nextInLine, seasonLineOf, seasonsOfSameLeague } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import NextSeasonButton from "@feat/leagues/components/NextSeasonButton";
import { StepLink } from "@feat/leagues/components/NextSeasonButton/styles";
import { SectionHeading } from "@feat/leagues/components/SeasonRecap/styles";
import { useSeasonLogos } from "@feat/leagues/hooks/useSeasonLogos";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";

import { Buttons, League, LeagueList, Name, ShowAll, Words } from "./styles";

type Props = {
  /** All seasons there are, newest first. */
  seasons: SeasonRecord[];
  /** A season whose league the page shows already. */
  except?: SeasonRecord;
};

const SHOWN_AT_FIRST = 3;

type IdleLeague = NonNullable<ReturnType<typeof nextInLine>>;

/** What every league that could play on but isn't goes on from, newest first. */
const idleLeagues = (seasons: SeasonRecord[], except?: SeasonRecord): IdleLeague[] => {
  const skipped = except && seasonLineOf(except).firstSeasonId;
  const leagueIds = [...new Set(seasons.map((season) => seasonLineOf(season).firstSeasonId))];
  return leagueIds.flatMap((leagueId) => {
    if (leagueId === skipped) return [];
    const ofLeague = seasonsOfSameLeague({ id: leagueId }, seasons);
    if (ofLeague.some(({ status }) => status === "active")) return [];
    return nextInLine({ id: leagueId }, seasons) ?? [];
  });
};

/** Leagues between two seasons, each with the button that starts its next one. */
const IdleLeagues: React.FunctionComponent<Props> = ({ seasons, except }) => {
  const [showsAll, setShowsAll] = React.useState(false);
  const leagues = React.useMemo(() => idleLeagues(seasons, except), [seasons, except]);
  const query = React.useMemo(
    () => ({
      selector: { id: { $in: leagues.flatMap(({ after }) => after.championTeamId ?? []) } },
    }),
    [leagues],
  );
  const { records: champions } = useStoredRecords<SeasonTeamRecord>("seasonTeams", query);
  const logos = useSeasonLogos(champions);
  // The button that was pressed is gone.
  const firstAddedRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (showsAll) firstAddedRef.current?.focus();
  }, [showsAll]);
  if (leagues.length === 0) return null;

  const shown = showsAll ? leagues : leagues.slice(0, SHOWN_AT_FIRST);
  return (
    <section aria-labelledby="idle-leagues" data-testid="hub-idle-leagues">
      <SectionHeading id="idle-leagues">Between seasons</SectionHeading>
      <LeagueList>
        {shown.map(({ after: season, line, isRestart }, i) => {
          const champion = champions.find(({ id }) => id === season.championTeamId);
          return (
            <League key={season.id}>
              {champion && <TeamLogo team={logos.get(champion.id)} size={48} />}
              <Words>
                <Name ref={i === SHOWN_AT_FIRST ? firstAddedRef : undefined} tabIndex={-1}>
                  {season.name}
                </Name>
                {isRestart ? (
                  <p>
                    You abandoned season {line.number}. Starting over begins at day 1, with the same
                    teams.
                  </p>
                ) : (
                  champion && <p>Won by {seasonTeamNames(champion).full}</p>
                )}
              </Words>
              <Buttons>
                <NextSeasonButton season={season} isQuiet />
                <StepLink to={`/leagues/${season.id}`} aria-label={`View ${season.name}`}>
                  View
                </StepLink>
              </Buttons>
            </League>
          );
        })}
      </LeagueList>
      {shown.length < leagues.length && (
        <ShowAll type="button" onClick={() => setShowsAll(true)}>
          Show all {leagues.length} leagues
        </ShowAll>
      )}
    </section>
  );
};

export default IdleLeagues;
