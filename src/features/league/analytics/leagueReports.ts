import { getTotalGameDays } from "@blipit/league";
import type { SeasonRecord } from "@feat/league/storage/types";
import { sendEvent } from "@shared/utils/analytics";

type SizedSeason = Pick<SeasonRecord, "preset" | "seasonLength" | "leagues">;

/** `games` is what each team plays before any playoffs. */
const sizeOf = ({ preset, seasonLength, leagues }: SizedSeason) => ({
  teams: leagues.reduce((sum, { teamIds }) => sum + teamIds.length, 0),
  games: getTotalGameDays(preset, seasonLength),
});

/** `generated`: BlipIt made every team. `picked`: with teams the player chose. `next`: season 2 and on. */
export type LeagueStart = "generated" | "picked" | "next";

export const reportLeagueStarted = (
  season: SizedSeason & Pick<SeasonRecord, "userCustomTeamId">,
  how: LeagueStart,
): void =>
  sendEvent("league_started", {
    ...sizeOf(season),
    managed: season.userCustomTeamId ? "yes" : "no",
    how,
  });

/** Call it only where the season's end was written, so that two tabs don't both report it. */
export const reportLeagueFinished = (season: SizedSeason): void =>
  sendEvent("league_finished", sizeOf(season));

export const reportLeagueAbandoned = (
  season: SizedSeason & Pick<SeasonRecord, "currentGameDay">,
): void => {
  const size = sizeOf(season);
  const played = Math.min(1, season.currentGameDay / size.games);
  sendEvent("league_abandoned", { ...size, played_percent: Math.round(played * 100) });
};
