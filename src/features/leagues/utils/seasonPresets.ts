import { findSeasonFormat, type SeasonRecord } from "@blipit/league";

export { getTotalGameDays } from "@blipit/league";

/** Such as "8 teams, 28 games each". */
export function seasonFormatText({
  preset,
  seasonLength,
}: Pick<SeasonRecord, "preset" | "seasonLength">): string {
  const format = findSeasonFormat(preset, seasonLength);
  return format
    ? `${format.teams} teams, ${format.gamesPerTeam} games each`
    : `${preset}, ${seasonLength}`;
}
