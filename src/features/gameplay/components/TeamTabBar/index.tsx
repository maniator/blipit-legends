import * as React from "react";

import { resolveTeamLabel } from "@feat/customTeams/adapters/customTeamAdapter";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";

import { TabBtn, Tabs } from "./styles";

interface Props {
  teams: [string, string];
  activeTeam: 0 | 1;
  onSelect: (team: 0 | 1) => void;
}

const TeamTabBar: React.FunctionComponent<Props> = ({ teams, activeTeam, onSelect }) => {
  const { teams: customTeams } = useCustomTeams();
  const label = (t: string) => resolveTeamLabel(t, customTeams);
  const away = React.useRef<HTMLButtonElement>(null);
  const home = React.useRef<HTMLButtonElement>(null);
  const handleKeyDown = (event: React.KeyboardEvent) => {
    let next: 0 | 1;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight")
      next = activeTeam === 0 ? 1 : 0;
    else return;
    event.preventDefault();
    onSelect(next);
    (next === 0 ? away : home).current?.focus();
  };

  return (
    <Tabs
      role="tablist"
      aria-label="Team stats and hits"
      data-testid="team-tab-bar"
      onKeyDown={handleKeyDown}
    >
      <TabBtn
        ref={away}
        tabIndex={activeTeam === 0 ? 0 : -1}
        $active={activeTeam === 0}
        type="button"
        role="tab"
        data-testid="team-tab-away"
        aria-selected={activeTeam === 0}
        onClick={() => onSelect(0)}
      >
        ▲ {label(teams[0])}
      </TabBtn>
      <TabBtn
        ref={home}
        tabIndex={activeTeam === 1 ? 0 : -1}
        $active={activeTeam === 1}
        type="button"
        role="tab"
        data-testid="team-tab-home"
        aria-selected={activeTeam === 1}
        onClick={() => onSelect(1)}
      >
        ▼ {label(teams[1])}
      </TabBtn>
    </Tabs>
  );
};

export default TeamTabBar;
