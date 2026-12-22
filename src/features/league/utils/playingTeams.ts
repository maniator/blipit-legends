const list = new Intl.ListFormat("en");

/** Why a season can't start with these teams, or null when all of them are free. */
export const playingTeamsReason = (
  teams: readonly { name: string; seasonName: string }[],
): string | null => {
  if (teams.length === 0) return null;
  const seasonNames = [...new Set(teams.map(({ seasonName }) => seasonName))];
  const who = seasonNames.map((seasonName) => {
    const names = teams.filter((team) => team.seasonName === seasonName).map(({ name }) => name);
    return `${list.format(names)} (${seasonName})`;
  });
  return (
    `A team can play in only one league at a time, and these are playing in another: ` +
    `${who.join("; ")}. They are free once that season is over.`
  );
};
