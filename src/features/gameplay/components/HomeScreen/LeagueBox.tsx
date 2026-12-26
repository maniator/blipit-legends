import * as React from "react";

import type { HomeLeagues } from "@feat/leagues/utils/homeLeagues";
import Icon from "@shared/components/Icon";

import { LeagueRow, LeagueRows, Progress } from "./styles";

export type LeagueBoxProps = {
  /** Undefined while they are being read. */
  leagues?: HomeLeagues;
  /** Called with the season to go on with. */
  onContinueSeason?: (id: string) => void;
  /** Opens the leagues page, which shows every league. */
  onOpenLeagues?: () => void;
  /** Opens the setup of a new league. */
  onStartLeague?: () => void;
};

/** Navigation to the complete list stays in the shortcut grid. */
const LeagueBox: React.FunctionComponent<LeagueBoxProps> = ({ leagues, onContinueSeason }) => {
  if (!leagues?.inPlay.length) return null;
  const solo = leagues.inPlay.length === 1;
  return (
    <LeagueRows aria-label="Your leagues">
      {leagues.inPlay.slice(0, 3).map(({ id, name, progress }) => (
        <li key={id}>
          <LeagueRow
            data-testid={solo ? "home-continue-season-button" : "home-league-row"}
            aria-label={solo ? `Continue ${name}` : undefined}
            onClick={() => onContinueSeason?.(id)}
          >
            <Icon name="trophy" size={20} />
            <span>
              Continue {name} <Progress>{progress}</Progress>
            </span>
            <Icon name="open" size={18} />
          </LeagueRow>
        </li>
      ))}
    </LeagueRows>
  );
};

export default LeagueBox;
