/**
 * Why a season can't start with these teams, or null when it can.
 *
 * A season copies every roster when it starts, so a team that is gone by then would play all its
 * games with nobody on the field.
 */
export const missingTeamsReason = (teams: { exists: boolean }[]): string | null => {
  const missing = teams.filter(({ exists }) => !exists).length;
  if (missing === 0) return null;
  return missing === 1
    ? "One of the chosen teams no longer exists. Go back to Teams and choose again."
    : `${missing} of the chosen teams no longer exist. Go back to Teams and choose again.`;
};
