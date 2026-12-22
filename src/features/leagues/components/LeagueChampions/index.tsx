import * as React from "react";

import { seasonsOfSameLeague } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";
import ChampionBanners from "@feat/leagues/components/ChampionBanners";
import { SectionHeading } from "@feat/leagues/components/SeasonRecap/styles";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";

const ALL_SEASONS = { selector: {} };

type Props = { season: Pick<SeasonRecord, "id" | "featureFlags"> };

/** The champions of one league, newest first. Nothing before its second one: a page shows its own. */
const LeagueChampions: React.FunctionComponent<Props> = ({ season }) => {
  const { records: seasons } = useStoredRecords<SeasonRecord>("seasons", ALL_SEASONS);
  const won = React.useMemo(
    () =>
      seasonsOfSameLeague(season, seasons)
        .filter(({ status, championTeamId }) => status === "complete" && championTeamId)
        .reverse(),
    [season, seasons],
  );
  if (won.length < 2) return null;
  return (
    <section aria-labelledby="league-champions">
      <SectionHeading id="league-champions">Champions of this league</SectionHeading>
      <ChampionBanners seasons={won} />
    </section>
  );
};

export default LeagueChampions;
