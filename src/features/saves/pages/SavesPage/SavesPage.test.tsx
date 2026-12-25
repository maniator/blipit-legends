import * as React from "react";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock SaveStore so tests don't need IndexedDB
vi.mock("@feat/saves/storage/saveStore", () => ({
  SaveStore: {
    listSaves: vi.fn().mockResolvedValue([]),
    deleteSave: vi.fn().mockResolvedValue(undefined),
  },
}));

// Mock teamsCollection so tests don't need IndexedDB
vi.mock("@storage/db", () => ({
  teamsCollection: vi.fn().mockResolvedValue({
    find: () => ({ exec: () => Promise.resolve([]) }),
  }),
}));

import { SaveStore } from "@feat/saves/storage/saveStore";
import { tellSavesMoved } from "@feat/saves/utils/savesMoved";

import { makeSaveDoc } from "@test/helpers/saves";

import SavesPage from "./index";

const mockOnLoadSave = vi.fn();
const mockOnSaveDeleted = vi.fn();

/** Wraps SavesPage inside a MemoryRouter with outlet context. */
function renderSavesPage(initialPath = "/saves") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/"
          element={
            <Outlet
              context={{
                onLoadSave: mockOnLoadSave,
                onSaveDeleted: mockOnSaveDeleted,
                onStartGame: vi.fn(),
              }}
            />
          }
        >
          <Route path="saves" element={<SavesPage />} />
          <Route index element={<div data-testid="home-screen" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

/** SavesPage-specific defaults that differ from the shared makeSaveDoc defaults. */
const pageDefaults = {
  name: "Team A vs Team B",
  seed: "abc123",
  homeTeamId: "TeamB",
  awayTeamId: "TeamA",
  createdAt: 1000000,
  updatedAt: 1000000,
} as const;

describe("SavesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(SaveStore.listSaves).mockResolvedValue([]);
  });

  it("renders the saves page", async () => {
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("saves-page")).toBeInTheDocument());
    expect(screen.getByRole("note")).toHaveTextContent(
      "Saves stay in this browser. Importing and exporting files is currently unavailable.",
    );
  });

  it("shows empty state when no saves exist", async () => {
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("saves-page-empty")).toBeInTheDocument());
    expect(screen.getByText(/no saves yet/i)).toBeInTheDocument();
  });

  it("shows the saves under their new ids when they moved to the new engine meanwhile", async () => {
    vi.mocked(SaveStore.listSaves).mockResolvedValue([makeSaveDoc({ ...pageDefaults })]);
    renderSavesPage();
    await screen.findByText("Team A vs Team B");
    vi.mocked(SaveStore.listSaves).mockResolvedValue([
      makeSaveDoc({ ...pageDefaults, id: "game_new", name: "Moved" }),
    ]);
    act(tellSavesMoved);
    await screen.findByText("Moved");
    await userEvent.click(screen.getByRole("button", { name: /delete/i }));
    fireEvent.click(screen.getByTestId("confirm-window-go-ahead"));
    expect(SaveStore.deleteSave).toHaveBeenCalledWith("game_new");
  });

  it("shows saves list when saves exist", async () => {
    vi.mocked(SaveStore.listSaves).mockResolvedValue([makeSaveDoc({ ...pageDefaults })]);
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("saves-list")).toBeInTheDocument());
    expect(screen.getByText("Team A vs Team B")).toBeInTheDocument();
  });

  it("calls onLoadSave when Load button is clicked", async () => {
    const save = makeSaveDoc({ ...pageDefaults });
    vi.mocked(SaveStore.listSaves).mockResolvedValue([save]);
    const user = userEvent.setup();
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("load-save-button")).toBeInTheDocument());
    await user.click(screen.getByTestId("load-save-button"));
    expect(mockOnLoadSave).toHaveBeenCalledWith(save);
  });

  it("deletes a save when Delete button is clicked", async () => {
    const save = makeSaveDoc({ ...pageDefaults });
    vi.mocked(SaveStore.listSaves).mockResolvedValue([save]);
    const user = userEvent.setup();
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("delete-save-button")).toBeInTheDocument());
    await user.click(screen.getByTestId("delete-save-button"));
    fireEvent.click(screen.getByTestId("confirm-window-go-ahead"));
    expect(SaveStore.deleteSave).toHaveBeenCalledWith("save_1");
    await waitFor(() => expect(mockOnSaveDeleted).toHaveBeenCalledTimes(1));
  });

  it("Back to Home button navigates to /", async () => {
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("saves-page-back-button")).toBeInTheDocument());
    const user = userEvent.setup();
    await user.click(screen.getByTestId("saves-page-back-button"));
    expect(screen.getByTestId("home-screen")).toBeInTheDocument();
  });

  it("keeps local saves loadable without JSON import or export controls", async () => {
    const save = makeSaveDoc({ ...pageDefaults });
    vi.mocked(SaveStore.listSaves).mockResolvedValue([save]);
    const user = userEvent.setup();
    renderSavesPage();
    await waitFor(() => expect(screen.getByTestId("load-save-button")).toBeInTheDocument());
    expect(screen.getByTestId("delete-save-button")).toBeInTheDocument();
    expect(screen.queryByTestId("import-save-file-input")).not.toBeInTheDocument();
    expect(screen.queryByTestId("paste-save-textarea")).not.toBeInTheDocument();
    expect(screen.queryByTestId("paste-save-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("paste-from-clipboard-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("export-save-button")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("load-save-button"));
    expect(mockOnLoadSave).toHaveBeenCalledWith(save);
  });
});
