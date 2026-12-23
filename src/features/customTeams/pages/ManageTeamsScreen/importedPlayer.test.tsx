import "fake-indexeddb/auto";

import { exportCustomPlayer } from "@feat/customTeams/storage/customTeamExportImport";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";

import { makePlayer } from "@test/helpers/customTeams";

import ManageTeamsScreen from "./index";

it("keeps an imported player and other unsaved work when the editor is left and opened again", async () => {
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
  const [number] = await screen.findAllByTestId("custom-team-player-number-input");
  fireEvent.change(number, { target: { value: "77" } });
  const player = makePlayer({ id: "p_second", name: "Second Player" });
  fireEvent.change(screen.getByTestId("import-lineup-player-input"), {
    target: { files: [new File([exportCustomPlayer(player)], "player.json")] },
  });
  await screen.findByDisplayValue("Second Player");

  fireEvent.click(screen.getByTestId("manage-teams-editor-back-button"));
  fireEvent.click(await screen.findByTestId("custom-team-edit-button"));
  expect(await screen.findByDisplayValue("Second Player")).toBeInTheDocument();
  expect(screen.getByDisplayValue("77")).toBeInTheDocument();
  const saved = async () => (await CustomTeamStore.getCustomTeam(id))?.roster.lineup;
  await waitFor(async () => expect(await saved()).toHaveLength(2));
});
