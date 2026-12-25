import "fake-indexeddb/auto";

import { exportCustomPlayer } from "@feat/customTeams/storage/customTeamExportImport";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";

import { makePlayer } from "@test/helpers/customTeams";
import { rowOf, setScreen } from "@test/helpers/teamEditor";

import ManageTeamsScreen from "./index";

it("keeps an imported player and other unsaved work when the editor is left and opened again", async () => {
  setScreen(false);
  const id = await CustomTeamStore.createCustomTeam({
    name: "Otters",
    abbreviation: "OTT",
    roster: { lineup: [makePlayer({ id: "p_first", name: "First Player" })], pitchers: [] },
  });
  const screenAt = <ManageTeamsScreen onBack={vi.fn()} />;
  render(
    <MemoryRouter initialEntries={["/teams"]}>
      <Routes>
        <Route path="/teams/:teamId?/:mode?" element={screenAt} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByTestId("custom-team-edit-button"));
  const openLineup = async () => fireEvent.click(await screen.findByTestId("team-card-lineup"));
  await openLineup();
  fireEvent.click(screen.getByTestId("custom-team-open-player"));
  fireEvent.change(screen.getByTestId("custom-team-player-number-input"), {
    target: { value: "77" },
  });
  fireEvent.click(screen.getByTestId("team-editor-back"));
  const player = makePlayer({ id: "p_second", name: "Second Player" });
  fireEvent.change(screen.getByTestId("import-lineup-player-input"), {
    target: { files: [new File([exportCustomPlayer(player)], "player.json")] },
  });
  await screen.findByText("Second Player");
  fireEvent.click(rowOf("Second Player"));
  expect(screen.getByTestId("locked-contact")).toBeInTheDocument();
  fireEvent.click(screen.getByTestId("team-editor-back"));

  fireEvent.click(screen.getByTestId("team-editor-back"));
  fireEvent.click(screen.getByTestId("manage-teams-editor-back-button"));
  fireEvent.click(await screen.findByTestId("custom-team-edit-button"));
  await openLineup();
  expect(await screen.findByText("Second Player")).toBeInTheDocument();
  expect(screen.getByText("#77")).toBeInTheDocument();
  const saved = async () => (await CustomTeamStore.getCustomTeam(id))?.roster.lineup;
  await waitFor(async () => expect(await saved()).toHaveLength(2));
});
