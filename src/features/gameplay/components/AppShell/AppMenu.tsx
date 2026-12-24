import * as React from "react";

import Icon from "@shared/components/Icon";
import ModalShell from "@shared/components/ModalShell";

import {
  MenuItemButton,
  MenuItemList,
  MenuItemMeta,
  MenuItemText,
  MenuSectionTitle,
  ShellMenuButton,
} from "./styles";

type Props = {
  pathname: string;
  hasActiveSession: boolean;
  onResumeCurrent: () => void;
  onGoHome: () => void;
  onGoExhibition: () => void;
  onGoLeagues: () => void;
  onGoSaves: () => void;
  onGoTeams: () => void;
  onGoStats: () => void;
  onGoHelp: () => void;
};

type MenuItem = {
  id: string;
  label: string;
  meta: string;
  onClick: () => void;
  isCurrent: boolean;
};

const isUnder = (pathname: string, base: string): boolean =>
  pathname === base || pathname.startsWith(`${base}/`);

const AppMenu: React.FunctionComponent<Props> = ({
  pathname,
  hasActiveSession,
  onResumeCurrent,
  onGoHome,
  onGoExhibition,
  onGoLeagues,
  onGoSaves,
  onGoTeams,
  onGoStats,
  onGoHelp,
}) => {
  const [open, setOpen] = React.useState(false);

  const closeMenu = React.useCallback(() => setOpen(false), []);
  const openMenu = React.useCallback(() => setOpen(true), []);

  const runAndClose = React.useCallback(
    (action: () => void) => () => {
      setOpen(false);
      action();
    },
    [],
  );

  const inGame = isUnder(pathname, "/game");
  const resumeLabel = inGame ? "Return to Active Game" : "Resume Current Game";

  const gameItems: MenuItem[] = hasActiveSession
    ? [
        {
          id: "resume",
          label: resumeLabel,
          meta: "Active game",
          onClick: runAndClose(onResumeCurrent),
          isCurrent: inGame,
        },
      ]
    : [];

  const navItems: MenuItem[] = [
    {
      id: "home",
      label: "Home",
      meta: "Start screen",
      onClick: runAndClose(onGoHome),
      isCurrent: pathname === "/",
    },
    {
      id: "exhibition",
      label: "New Exhibition Game",
      meta: "Set up and play",
      onClick: runAndClose(onGoExhibition),
      isCurrent: isUnder(pathname, "/exhibition"),
    },
    {
      id: "leagues",
      label: "Leagues",
      meta: "Season hub",
      onClick: runAndClose(onGoLeagues),
      isCurrent: isUnder(pathname, "/leagues"),
    },
    {
      id: "saves",
      label: "Saved Games",
      meta: "Load and manage",
      onClick: runAndClose(onGoSaves),
      isCurrent: isUnder(pathname, "/saves"),
    },
    {
      id: "teams",
      label: "Manage Teams",
      meta: "Rosters and uniforms",
      onClick: runAndClose(onGoTeams),
      isCurrent: isUnder(pathname, "/teams"),
    },
    {
      id: "stats",
      label: "Career Stats",
      meta: "Teams and players",
      onClick: runAndClose(onGoStats),
      isCurrent: isUnder(pathname, "/stats"),
    },
    {
      id: "help",
      label: "How to Play",
      meta: "Rules and controls",
      onClick: runAndClose(onGoHelp),
      isCurrent: isUnder(pathname, "/help"),
    },
  ];

  return (
    <>
      <ShellMenuButton
        type="button"
        onClick={openMenu}
        aria-label="Open app menu"
        data-testid="global-menu-trigger"
      >
        <Icon name="more" /> Menu
      </ShellMenuButton>
      <ModalShell title="Menu" open={open} onClose={closeMenu} className="app-shell-menu-dialog">
        {gameItems.length > 0 && (
          <>
            <MenuSectionTitle>Active Game</MenuSectionTitle>
            <MenuItemList>
              {gameItems.map((item) => (
                <li key={item.id}>
                  <MenuItemButton
                    type="button"
                    onClick={item.onClick}
                    data-testid={`global-menu-item-${item.id}`}
                    aria-current={item.isCurrent ? "page" : undefined}
                  >
                    <MenuItemText>{item.label}</MenuItemText>
                    <MenuItemMeta>{item.meta}</MenuItemMeta>
                  </MenuItemButton>
                </li>
              ))}
            </MenuItemList>
          </>
        )}
        <MenuSectionTitle>Navigate</MenuSectionTitle>
        <MenuItemList>
          {navItems.map((item) => (
            <li key={item.id}>
              <MenuItemButton
                type="button"
                onClick={item.onClick}
                data-testid={`global-menu-item-${item.id}`}
                aria-current={item.isCurrent ? "page" : undefined}
              >
                <MenuItemText>{item.label}</MenuItemText>
                <MenuItemMeta>{item.meta}</MenuItemMeta>
              </MenuItemButton>
            </li>
          ))}
        </MenuItemList>
      </ModalShell>
    </>
  );
};

export default AppMenu;
