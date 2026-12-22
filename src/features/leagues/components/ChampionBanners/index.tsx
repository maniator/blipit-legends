import * as React from "react";

import { seasonLineOf } from "@blipit/league";
import type { SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { formatRecord } from "@feat/leagues/components/SeasonRecap/format";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { seasonTeamLogo } from "@feat/leagues/utils/seasonTeamLogo";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import { teamColorsOf, textOn } from "@shared/utils/teamColors";

import type { TeamRecord } from "@storage/types";

import NextChampionBanner from "./NextChampionBanner";
import {
  Banner,
  BannerDate,
  BannerLink,
  BannerRecord,
  BannerSeason,
  BannerTeam,
  Rafters,
} from "./styles";

type Props = {
  /** Newest first. Seasons without a champion are left out. */
  seasons: SeasonRecord[];
  /** The season whose league can play on: an empty spot in front starts its next one. */
  playOnAfter?: SeasonRecord;
};

const dateOf = ({ completedAt, createdAt }: SeasonRecord): string =>
  new Date(completedAt ?? createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** A banner in the rafters for every season that was won. */
const ChampionBanners: React.FunctionComponent<Props> = ({ seasons, playOnAfter }) => {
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
  const leagueIds = new Set(seasons.map((season) => seasonLineOf(season).firstSeasonId));
  const clubById = new Map(clubs.map((club) => [club.id, club]));

  return (
    <Rafters data-testid="champion-banners">
      {playOnAfter && <NextChampionBanner season={playOnAfter} namesLeague={leagueIds.size > 1} />}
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
