import "fake-indexeddb/auto";

import * as React from "react";

import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

import { makePlayer } from "@test/helpers/customTeams";
import { setScreen } from "@test/helpers/teamEditor";

import ManageTeamsScreen from ".";

const nameField = () => screen.findByTestId<HTMLInputElement>("custom-team-name-input");
const cardOf = async (name: string) =>
  (await screen.findByText(name)).closest<HTMLElement>("[data-testid=custom-team-list-item]")!;

const makeTeam = (name: string) =>
  CustomTeamStore.createCustomTeam({
    name,
    abbreviation: name.slice(0, 3).toUpperCase(),
    roster: { lineup: [makePlayer({ id: `p_${name}`, name: `${name} Player` })], pitchers: [] },
  });

const openAt = (path: string) => {
  const element = <ManageTeamsScreen onBack={vi.fn()} />;
  const router = createMemoryRouter(
    [
      { path: "/teams", element },
      { path: "/teams/new", element },
      { path: "/teams/:teamId/edit", element },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(async () => {
  setScreen(false);
  sessionStorage.clear();
  for (const { id } of await CustomTeamStore.listCustomTeams())
    await CustomTeamStore.deleteCustomTeam(id);
});

it("keeps two teams apart when the browser's history goes from one to the other", async () => {
  const [otters, bears] = [await makeTeam("Otters"), await makeTeam("Bears")];
  const router = openAt(`/teams/${otters}/edit?part=name`);
  expect((await nameField()).value).toBe("Otters");
  await act(() => router.navigate(`/teams/${bears}/edit?part=name`));
  expect((await nameField()).value).toBe("Bears");
});

it("shows on the list which work isn't saved yet, and goes back to that team", async () => {
  const otters = await makeTeam("Otters");
  openAt(`/teams/${otters}/edit`);
  fireEvent.click(await screen.findByTestId("team-card-name"));
  fireEvent.change(await nameField(), { target: { value: "Big Otters" } });
  fireEvent.click(screen.getByTestId("team-editor-back"));
  fireEvent.click(await screen.findByTestId("manage-teams-editor-back-button"));
  const card = within(await cardOf("Otters"));
  expect(card.getByText(/changes you haven’t saved/)).toBeVisible();
  expect(card.getByRole("button", { name: "Edit Otters" })).toHaveFocus();
});

it("offers to go on with a new team that isn't saved", async () => {
  openAt("/teams/new");
  fireEvent.change(await nameField(), { target: { value: "Herons" } });
  fireEvent.click(screen.getByTestId("manage-teams-editor-back-button"));
  expect(await screen.findByRole("button", { name: "Continue your new team" })).toHaveFocus();
});

it("gives focus to the next team after one is deleted", async () => {
  await makeTeam("Otters");
  await makeTeam("Bears");
  openAt("/teams");
  vi.useFakeTimers({ toFake: ["Date"] });
  fireEvent.click(await screen.findByRole("button", { name: "Delete Otters" }));
  vi.setSystemTime(Date.now() + 1000);
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  vi.useRealTimers();
  expect(await screen.findByText("Otters is deleted.")).toBeInTheDocument();
  await vi.waitFor(() => expect(screen.getByRole("button", { name: "Edit Bears" })).toHaveFocus());
});

it("fills a short team to 26 on one press and keeps who was there", async () => {
  await makeTeam("Otters");
  openAt("/teams");
  const card = within(await cardOf("Otters"));
  expect(card.getByText("25 players short, no backup catcher")).toBeVisible();
  fireEvent.click(card.getByRole("button", { name: "Fill Otters to 26" }));

  expect(await screen.findByTestId("team-filled-message")).toHaveTextContent(
    "Otters now has 26 players, and 25 of them are new.",
  );
  await vi.waitFor(() => expect(screen.queryByTestId("custom-team-fill-button")).toBeNull());
  expect(screen.getByRole("button", { name: "Edit Otters" })).toHaveFocus();
  const [otters] = await CustomTeamStore.listCustomTeams();
  expect(otters.roster.lineup[0].name).toBe("Otters Player");
});

it("leaves filling to the editor while a team has changes that aren't saved", async () => {
  const otters = await makeTeam("Otters");
  openAt(`/teams/${otters}/edit?part=name`);
  fireEvent.change(await nameField(), { target: { value: "Big Otters" } });
  fireEvent.click(screen.getByTestId("team-editor-back"));
  fireEvent.click(await screen.findByTestId("manage-teams-editor-back-button"));
  const card = within(await cardOf("Otters"));
  expect(card.getByText("25 players short, no backup catcher")).toBeVisible();
  expect(card.queryByTestId("custom-team-fill-button")).toBeNull();
});
