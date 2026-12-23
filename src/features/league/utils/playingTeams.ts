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
  const [them, those] = [teams.length > 1 ? "them" : "it", seasonNames.length > 1];
  return (
    `Already playing in another league: ${who.join("; ")}. To free ${them}, finish or abandon ` +
    `${those ? "those seasons" : "that season"}.`
  );
};
