import * as React from "react";

import { parseLook } from "@blipit/league";
import type { SavedLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";
import { parseTeamColors } from "@shared/utils/teamColors";
import { teamShirtNumbers } from "@shared/utils/teamShirtNumbers";

/**
 * Looks of those who are in the game but no longer on the team, as in a game loaded after a roster
 * change.
 */
const looksOfOthers = async (ids: readonly string[], known: SavedLooks[string]["players"] = {}) => {
  const others = ids.filter((id) => !known[id]);
  return others.length > 0 ? CustomTeamStore.listPlayerLooks(others) : {};
};

/** Nothing for a team that isn't saved, or can't be read: that is no reason to lose the game. */
const lookUp = async (
  id: string,
  playing: readonly string[],
): Promise<[id: string, look: SavedLooks[string]][]> => {
  try {
    const team = await CustomTeamStore.getCustomTeam(id);
    if (!team) {
      const players = await looksOfOthers(playing);
      return Object.keys(players).length > 0 ? [[id, { players }]] : [];
    }
    const { name, city, colors, logo, jersey, abbreviation } = team;
    const { lineup, bench = [], pitchers } = team.roster;
    const onTeam = Object.fromEntries(
      [...lineup, ...bench, ...pitchers].flatMap((player) => {
        const saved = parseLook(player.look);
        return saved ? [[player.id, saved]] : [];
      }),
    );
    const look = {
      colors: parseTeamColors(colors),
      abbreviation: abbreviation?.trim(),
      numbers: Object.fromEntries(teamShirtNumbers(team)),
      players: { ...(await looksOfOthers(playing, onTeam)), ...onTeam },
      logo: { id, name, city, colors, logo, jersey },
    };
    return [[id, look]];
  } catch (error) {
    appLog.warn("[broadcast] Could not read a team's colors, logo and players:", error);
    return [];
  }
};

const NOBODY = [[], []] as const;

/**
 * What users chose for these teams in the team editor, and how everyone in the game looks. Null
 * until it has been looked up.
 */
export const useSavedLooks = (
  [away, home]: readonly [string, string],
  playing: readonly [readonly string[], readonly string[]] = NOBODY,
): SavedLooks | null => {
  const teams = `${away} ${home}`;
  const [found, setFound] = React.useState<{ teams: string; looks: SavedLooks } | null>(null);
  const players = React.useRef(playing);
  players.current = playing;
  React.useEffect(() => {
    let wanted = true;
    void Promise.all([away, home].map((id, i) => lookUp(id, players.current[i]))).then((looks) => {
      if (wanted) setFound({ teams: `${away} ${home}`, looks: Object.fromEntries(looks.flat()) });
    });
    return () => {
      wanted = false;
    };
  }, [away, home]);
  // Another game's teams would open the 3D game in the wrong colors first.
  return found?.teams === teams ? found.looks : null;
};
