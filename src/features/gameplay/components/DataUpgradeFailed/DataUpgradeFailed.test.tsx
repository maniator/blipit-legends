import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteRawDatabases, readRawBackup } from "@storage/rawIndexedDb";
import { downloadJson } from "@storage/saveIO";

import DataUpgradeFailed from "./index";

vi.mock("@storage/rawIndexedDb", () => ({
  deleteRawDatabases: vi.fn(),
  readRawBackup: vi.fn(),
}));
vi.mock("@storage/saveIO", () => ({ downloadJson: vi.fn() }));

const reload = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("location", { ...window.location, reload });
  render(<DataUpgradeFailed error={{ code: "DM4" }} />);
});

describe("DataUpgradeFailed", () => {
  it("says the data is safe and shows the problem code", () => {
    expect(screen.getByRole("heading")).toHaveTextContent("Your data is safe");
    expect(screen.getByText(/Problem code: DM4/)).toBeInTheDocument();
  });

  it("reloads the page to try again", () => {
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("downloads a copy of the data", async () => {
    const backup = { createdAt: "2026-01-02T00:00:00.000Z", databases: {} };
    vi.mocked(readRawBackup).mockResolvedValue(backup as never);
    fireEvent.click(screen.getByTestId("download-data-copy"));

    expect(await screen.findByText(/sent to your downloads/)).toBeInTheDocument();
    expect(downloadJson).toHaveBeenCalledWith(
      JSON.stringify(backup),
      "ballgame-data-2026-01-02.json",
    );
  });

  it("says so when the copy can't be made", async () => {
    vi.mocked(readRawBackup).mockRejectedValue(new Error("no"));
    fireEvent.click(screen.getByTestId("download-data-copy"));

    expect(await screen.findByText(/could not be made/)).toBeInTheDocument();
    expect(screen.getByTestId("download-data-copy")).toBeEnabled();
  });

  it("erases only after a confirmation", async () => {
    fireEvent.click(screen.getByTestId("erase-data"));
    expect(deleteRawDatabases).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("confirm-erase-data"));

    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(deleteRawDatabases).toHaveBeenCalledTimes(1);
  });

  it("does not reload when erasing fails", async () => {
    vi.mocked(deleteRawDatabases).mockRejectedValueOnce(new Error("blocked"));
    fireEvent.click(screen.getByTestId("erase-data"));
    fireEvent.click(screen.getByTestId("confirm-erase-data"));

    expect(await screen.findByText(/Close other tabs/)).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });
});
