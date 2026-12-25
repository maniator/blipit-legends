import * as React from "react";

import CustomTeamEditor from "@feat/customTeams/components/CustomTeamEditor";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";

type Props = React.ComponentProps<typeof CustomTeamEditor>;

/** Makes the screen as narrow as a phone's, or as wide as a desktop's. */
export const setScreen = (isDesktop: boolean) =>
  vi.stubGlobal("matchMedia", () => ({ matches: isDesktop }));

/** Opens the team editor at its first page, on a phone unless a test asks for a desktop. */
export const renderEditor = (props: Partial<Props> = {}, isDesktop = false) => {
  setScreen(isDesktop);
  return render(
    <MemoryRouter initialEntries={["/teams/new"]}>
      <CustomTeamEditor onSave={vi.fn()} onCancel={vi.fn()} {...props} />
    </MemoryRouter>,
  );
};

export const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));

/** Opens a part, from the guide's steps or from the team's page. */
export const openPart = (part: "name" | "look" | "players") => {
  const back = screen.queryByTestId("team-editor-back");
  if (back) fireEvent.click(back);
  if (screen.queryByTestId("team-editor-back")) click("team-editor-back");
  const step = screen.queryByTestId(`team-step-${part}`);
  if (step) return fireEvent.click(step);
  click(part === "players" ? "team-card-lineup" : `team-card-${part}`);
};

export const openLook = (tab: "colors" | "jersey" | "mascot") => {
  openPart("look");
  click(`look-tab-${tab}`);
};

/** Opens somebody on the roster by name. */
export const openPlayer = (name: string) => {
  openPart("players");
  fireEvent.click(rowOf(name));
};

export const rows = () => screen.queryAllByTestId("custom-team-open-player");
export const rowOf = (name: string): HTMLElement =>
  rows().find((row) => row.textContent?.includes(name))!;

export const save = () => {
  // A player's own screen has no save button.
  if (screen.queryByTestId("custom-team-player-done")) click("custom-team-player-done");
  return act(async () => click("custom-team-save-button"));
};
