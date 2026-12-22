import type { SeasonTeamRecord } from "@feat/league/storage/types";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";

type SeasonTeam = Pick<SeasonTeamRecord, "customTeamId" | "rosterSnapshot">;

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

/** The logo of a team that was deleted, which keeps its name in the season, but no picked colors or mascot. */
export const seasonTeamLogo = ({ customTeamId, rosterSnapshot }: SeasonTeam): TeamWithLogo => ({
  id: customTeamId,
  name: textOf(rosterSnapshot.name) ?? customTeamId,
  city: textOf(rosterSnapshot.city),
});
