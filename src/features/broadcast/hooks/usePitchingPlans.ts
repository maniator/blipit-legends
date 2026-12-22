import * as React from "react";

import type { PitchingPlans } from "@feat/broadcast/timeline/bullpen";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";

import type { TeamWithRoster } from "@storage/types";

const rolesOf = (team: TeamWithRoster | null): Record<string, string> =>
  Object.fromEntries(
    (team?.roster.pitchers ?? []).flatMap(({ id, pitchingRole }) =>
      pitchingRole ? [[id, pitchingRole]] : [],
    ),
  );

/** Which pitchers start and which relieve, and how soon the computer goes to its bullpen. */
export const usePitchingPlans = (
  [away, home]: readonly string[],
  aggressiveness: number,
): PitchingPlans => {
  const awayTeam = useTeamWithRoster(away);
  const homeTeam = useTeamWithRoster(home);
  return React.useMemo(
    () => ({ roles: [rolesOf(awayTeam), rolesOf(homeTeam)], aggressiveness }),
    [awayTeam, homeTeam, aggressiveness],
  );
};
