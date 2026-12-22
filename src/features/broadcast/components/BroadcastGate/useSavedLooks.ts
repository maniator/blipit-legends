import * as React from "react";

import type { SavedLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";
import { parseTeamColors } from "@shared/utils/teamColors";

const NOTHING_SAVED: SavedLooks = {};

/** What users chose for these teams in the team editor. Null until it has been looked up. */
export const useSavedLooks = ([away, home]: readonly [string, string]): SavedLooks | null => {
  const teams = `${away} ${home}`;
  const [found, setFound] = React.useState<{ teams: string; looks: SavedLooks } | null>(null);
  React.useEffect(() => {
    let wanted = true;
    const lookUp = async (): Promise<SavedLooks> => {
      const saved = await CustomTeamStore.listCustomTeams({
        includeArchived: true,
        withRoster: false,
      });
      return Object.fromEntries(
        saved
          .filter(({ id }) => id === away || id === home)
          .map(({ id, name, city, colors, logo, abbreviation }) => [
            id,
            {
              colors: parseTeamColors(colors),
              abbreviation: abbreviation?.trim(),
              logo: { id, name, city, colors, logo },
            },
          ]),
      );
    };
    lookUp()
      .catch((error: unknown) => {
        // Automatic colors are no reason to lose the game.
        appLog.warn("[broadcast] Could not read the teams' colors:", error);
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
