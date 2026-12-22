import * as React from "react";

import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { formatRecord } from "@feat/leagues/components/SeasonRecap/format";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { seasonTeamLogo } from "@feat/leagues/utils/seasonTeamLogo";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { teamColorsOf, textOn } from "@shared/utils/teamColors";

import type { TeamRecord } from "@storage/types";

import {
  Banner,
  BannerDate,
  BannerLink,
  BannerRecord,
  BannerSeason,
  BannerTeam,
  EmptyBanner,
  Rafters,
} from "./styles";

type Props = {
  /** Newest first. Seasons without a champion are left out. */
  seasons: SeasonRecord[];
  /** Whether an empty spot waits for the next champion. */
  roomForNext?: boolean;
};

const dateOf = ({ completedAt, createdAt }: SeasonRecord): string =>
  new Date(completedAt ?? createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** A banner in the rafters for every season that was won. */
const ChampionBanners: React.FunctionComponent<Props> = ({ seasons, roomForNext = false }) => {
  const query = React.useMemo(
    () => ({ selector: { id: { $in: seasons.flatMap((s) => s.championTeamId ?? []) } } }),
    [seasons],
  );
  const { records: champions } = useStoredRecords<SeasonTeamRecord>("seasonTeams", query);
  const clubsQuery = React.useMemo(
    () => ({ selector: { id: { $in: champions.map(({ customTeamId }) => customTeamId) } } }),
    [champions],
  );
  const { records: clubs, loading } = useStoredRecords<TeamRecord>("teams", clubsQuery);
  if (loading) return null;

  const championById = new Map(champions.map((team) => [team.id, team]));
  const clubById = new Map(clubs.map((club) => [club.id, club]));

  return (
    <Rafters data-testid="champion-banners">
      {roomForNext && (
        <li>
          <EmptyBanner>Who’s next?</EmptyBanner>
          <BannerSeason>Next season</BannerSeason>
        </li>
      )}
      {seasons.map((season) => {
        const champion = championById.get(season.championTeamId ?? "");
        if (!champion) return null;
        const { full, short } = seasonTeamNames(champion);
        const logo = clubById.get(champion.customTeamId) ?? seasonTeamLogo(champion);
        const colors = teamColorsOf(logo);
        return (
          <li key={season.id}>
            <BannerLink to={`/leagues/${season.id}`} aria-label={`${season.name}: ${full}`}>
              <Banner $colors={colors} $ink={textOn(colors.primary)}>
                <TeamLogo team={logo} size={44} />
                <BannerTeam>{short}</BannerTeam>
                {champion.wins > 0 && <BannerRecord>{formatRecord(champion)}</BannerRecord>}
              </Banner>
              <BannerSeason>{season.name}</BannerSeason>
              <BannerDate>{dateOf(season)}</BannerDate>
            </BannerLink>
          </li>
        );
      })}
    </Rafters>
  );
};

export default ChampionBanners;
