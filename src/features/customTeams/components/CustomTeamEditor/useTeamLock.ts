import * as React from "react";

import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";

/** Whether a saved team plays in a season now, so that its players and names have to stay. */
export const useTeamLock = (teamId: string | undefined): boolean => {
  const [isLocked, setIsLocked] = React.useState(false);
  React.useEffect(() => {
    if (!teamId) return;
    let isCurrent = true;
    CustomTeamStore.isTeamLocked(teamId)
      .then((locked) => isCurrent && setIsLocked(locked))
      // Saving asks again, and says so then.
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [teamId]);
  return isLocked;
};
