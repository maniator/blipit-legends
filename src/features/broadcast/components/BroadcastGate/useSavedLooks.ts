import * as React from "react";

import { shirtNumbers } from "@blipit/league";
import type { SavedLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";
import { parseTeamColors } from "@shared/utils/teamColors";

import type { TeamWithRoster } from "@storage/types";

const NOTHING_SAVED: SavedLooks = {};

/** From the whole roster, so that nobody's number depends on who plays today. */
const numbersOf = ({ id, roster }: TeamWithRoster): Record<string, number> =>
  Object.fromEntries(
    shirtNumbers(id, [...roster.lineup, ...(roster.bench ?? []), ...roster.pitchers]),
  );

/** What users chose for these teams in the team editor. Null until it has been looked up. */
export const useSavedLooks = ([away, home]: readonly [string, string]): SavedLooks | null => {
  const teams = `${away} ${home}`;
  const [found, setFound] = React.useState<{ teams: string; looks: SavedLooks } | null>(null);
  React.useEffect(() => {
    let wanted = true;
    const lookUp = async (): Promise<SavedLooks> => {
      const saved = await Promise.all([away, home].map((id) => CustomTeamStore.getCustomTeam(id)));
      return Object.fromEntries(
        saved.flatMap((team) =>
          team
            ? [
                [
                  team.id,
                  {
                    colors: parseTeamColors(team.colors),
                    abbreviation: team.abbreviation?.trim(),
                    numbers: numbersOf(team),
                  },
                ],
              ]
            : [],
        ),
      );
    };
    lookUp()
      .catch((error: unknown) => {
        // Automatic colors are no reason to lose the game.
        appLog.warn("[broadcast] Could not read the teams' colors and numbers:", error);
        return NOTHING_SAVED;
      })
      .then((looks) => wanted && setFound({ teams: `${away} ${home}`, looks }));
    return () => {
      wanted = false;
    };
  }, [away, home]);
  // Another game's teams would open the 3D game in the wrong colors first.
  return found?.teams === teams ? found.looks : null;
};
