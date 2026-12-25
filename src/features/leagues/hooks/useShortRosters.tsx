import * as React from "react";

import ShortRosters from "@feat/leagues/components/ShortRosters";
import {
  type LeagueRoster,
  leagueRosters,
  needsPlayers,
} from "@feat/leagues/components/ShortRosters/leagueRosters";

interface Question {
  teams: LeagueRoster[];
  goAhead: string;
  answer: (starts: boolean) => void;
}

/**
 * Asks once, before a season starts, whether to fill the teams that have too few players. Render
 * `question` somewhere on the page.
 */
export function useShortRosters() {
  const [asked, setAsked] = React.useState<Question | null>(null);

  /**
   * @param goAhead What starts the season, such as "Play season 2".
   * @returns Whether to start it. At once when every team is full, else once the player has said.
   */
  const askAboutRosters = React.useCallback(
    async (teamIds: string[], goAhead: string): Promise<boolean> => {
      const teams = await leagueRosters(teamIds);
      if (!teams.some(needsPlayers)) return true;
      return new Promise((resolve) => {
        const answer = (starts: boolean) => {
          setAsked(null);
          resolve(starts);
        };
        setAsked({ teams, goAhead, answer });
      });
    },
    [],
  );

  const question = asked && (
    <ShortRosters
      teams={asked.teams}
      goAhead={asked.goAhead}
      onGoAhead={() => asked.answer(true)}
      onClose={() => asked.answer(false)}
    />
  );
  return { askAboutRosters, question };
}
