import * as React from "react";

import { parseLook } from "@blipit/league";
import type { SavedLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";
import { parseTeamColors } from "@shared/utils/teamColors";
import { teamShirtNumbers } from "@shared/utils/teamShirtNumbers";

/** Nothing for a team that isn't saved, or can't be read: that is no reason to lose the game. */
const lookUp = async (id: string): Promise<[id: string, look: SavedLooks[string]][]> => {
  try {
    const team = await CustomTeamStore.getCustomTeam(id);
    if (!team) return [];
    const { name, city, colors, logo, abbreviation } = team;
    const { lineup, bench = [], pitchers } = team.roster;
    const look = {
      colors: parseTeamColors(colors),
      abbreviation: abbreviation?.trim(),
      numbers: Object.fromEntries(teamShirtNumbers(team)),
      players: Object.fromEntries(
        [...lineup, ...bench, ...pitchers].flatMap((player) => {
          const saved = parseLook(player.look);
          return saved ? [[player.id, saved]] : [];
        }),
      ),
      logo: { id, name, city, colors, logo },
    };
    return [[id, look]];
  } catch (error) {
    appLog.warn("[broadcast] Could not read a team's colors, logo and players:", error);
    return [];
  }
};

/** What users chose for these teams in the team editor. Null until it has been looked up. */
export const useSavedLooks = ([away, home]: readonly [string, string]): SavedLooks | null => {
  const teams = `${away} ${home}`;
  const [found, setFound] = React.useState<{ teams: string; looks: SavedLooks } | null>(null);
  React.useEffect(() => {
    let wanted = true;
    void Promise.all([away, home].map(lookUp)).then((looks) => {
      if (wanted) setFound({ teams: `${away} ${home}`, looks: Object.fromEntries(looks.flat()) });
    });
    return () => {
      wanted = false;
    };
  }, [away, home]);
  // Another game's teams would open the 3D game in the wrong colors first.
  return found?.teams === teams ? found.looks : null;
};
