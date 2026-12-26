import * as React from "react";

import NameStamp from "@feat/gameplay/components/NameStamp";
import { HELP_HOME } from "@feat/help/helpAddress";
import AppHeader, { type HeaderItem } from "@shared/components/AppHeader";
import Icon from "@shared/components/Icon";
import { useLocation, useNavigate } from "react-router";

import type { AppShellOutletContext } from "@storage/types";

import { BrandLockup } from "./styles";

type Props = {
  actions: AppShellOutletContext;
  openHelp: (() => void) | null;
  openSaves: (() => void) | null;
  settings: React.ReactNode;
  onPanelChange: (open: boolean) => void;
};

export default function Navigation({
  actions,
  openHelp,
  openSaves,
  settings,
  onPanelChange,
}: Props) {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const inGame = !!(openHelp || openSaves);
  const section = pathname.split("/")[1];
  const items: HeaderItem[] = [
    {
      id: "leagues",
      label: "Leagues",
      icon: <Icon name="trophy" size={19} />,
      href: "/leagues",
      onSelect: () => navigate("/leagues"),
      current: section === "leagues" || pathname.startsWith("/game/league/"),
      essential: !inGame,
    },
    {
      id: "teams",
      label: "Teams",
      icon: <Icon name="teams" size={20} />,
      href: "/teams",
      onSelect: actions.onManageTeams,
      current: section === "teams",
      essential: !inGame,
    },
    {
      id: "saves",
      label: "Saves",
      icon: <Icon name="saves" size={18} />,
      href: openSaves ? undefined : "/saves",
      onSelect: openSaves ?? actions.onLoadSaves,
      current: section === "saves",
      essential: inGame,
      testId: openSaves ? "saves-button" : undefined,
      accessibleName: openSaves ? "Open saves panel" : undefined,
    },
    {
      id: "stats",
      label: "Career Stats",
      icon: <Icon name="stats" size={19} />,
      href: "/stats",
      onSelect: actions.onCareerStats,
      current: section === "stats" || section === "career-stats",
    },
    {
      id: "help",
      label: "Help",
      icon: <Icon name="help" size={20} />,
      href: openHelp ? undefined : HELP_HOME,
      onSelect: openHelp ?? actions.onHelp,
      current: section === "help",
      essential: inGame,
      testId: openHelp ? "instructions-help-button" : undefined,
      accessibleName: openHelp ? "Help · How to play" : undefined,
    },
  ];

  return (
    <AppHeader
      route={key}
      home={{
        label: "BlipIt Baseball Legends Home",
        href: "/",
        current: pathname === "/",
        onSelect: actions.onBackToHome,
        testId: pathname === "/game" ? "back-to-home-button" : undefined,
      }}
      brand={
        <BrandLockup>
          <img width={44} height={44} alt="" src="/images/logo-mark.svg" />
          <NameStamp />
        </BrandLockup>
      }
      items={items}
      settings={settings}
      onPanelChange={onPanelChange}
    />
  );
}
