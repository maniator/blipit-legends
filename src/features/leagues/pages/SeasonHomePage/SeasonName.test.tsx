import { renameSeason } from "@feat/league/storage/leagueStore";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SeasonName from "./SeasonName";

vi.mock("@feat/league/storage/leagueStore", () => ({ renameSeason: vi.fn() }));

const startRenaming = (name: string) => {
  render(<SeasonName season={{ id: "s_1", name: "New Season", status: "active" }} />);
  fireEvent.click(screen.getByRole("button", { name: "Rename season" }));
  const input = screen.getByRole("textbox", { name: "Season name" });
  expect(input).toHaveValue("New Season");
  fireEvent.change(input, { target: { value: name } });
  return input;
};

const save = () => fireEvent.click(screen.getByRole("button", { name: "Save season name" }));

describe("SeasonName", () => {
  beforeEach(() => {
    vi.mocked(renameSeason).mockReset().mockResolvedValue(undefined);
  });

  it("saves the new name and gives the focus back", async () => {
    startRenaming("Summer of 26");
    save();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Rename season" })).toHaveFocus(),
    );
    expect(renameSeason).toHaveBeenCalledWith("s_1", "Summer of 26");
  });

  it("refuses an empty name", () => {
    startRenaming("  ");
    save();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a name.");
    expect(renameSeason).not.toHaveBeenCalled();
  });

  it("changes nothing on Escape", () => {
    fireEvent.keyDown(startRenaming("Other"), { key: "Escape" });
    expect(screen.getByRole("heading")).toHaveTextContent("New Season");
    expect(renameSeason).not.toHaveBeenCalled();
  });

  it("stays open when the name can't be stored", async () => {
    vi.mocked(renameSeason).mockRejectedValue(new Error("disk"));
    startRenaming("Other");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("textbox")).toHaveValue("Other");
  });
});
