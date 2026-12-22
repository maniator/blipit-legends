import * as React from "react";

import { isSeasonActive, patchStored } from "@feat/league/utils/seasonLock";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@storage/db";

import AbandonSeasonButton from "./index";

vi.mock("@feat/league/utils/seasonLock", () => ({
  isSeasonActive: vi.fn(),
  patchStored: vi.fn(),
}));
vi.mock("@storage/db", () => ({ getDb: vi.fn() }));

const mockSeason = (status: string) => {
  vi.mocked(isSeasonActive).mockResolvedValue(status === "active");
  vi.mocked(getDb).mockResolvedValue({
    seasons: { findOne: () => ({ exec: async () => ({ status }) }) },
  } as unknown as Awaited<ReturnType<typeof getDb>>);
};

const openDialog = async () => {
  render(<AbandonSeasonButton season={{ id: "s_1", name: "Spring" }} />);
  await userEvent.click(screen.getByTestId("abandon-season-button"));
  expect(screen.getByRole("alertdialog", { name: /Abandon 'Spring'/ })).toBeInTheDocument();
};

describe("AbandonSeasonButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom does not implement modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    mockSeason("active");
  });

  it("abandons an active season only after the confirmation", async () => {
    await openDialog();
    expect(patchStored).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("confirm-abandon-season"));

    expect(patchStored).toHaveBeenCalledWith(
      { status: "active" },
      expect.objectContaining({ status: "abandoned" }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("changes nothing on Cancel", async () => {
    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(patchStored).not.toHaveBeenCalled();
  });

  it("leaves a season that has just finished alone", async () => {
    mockSeason("complete");
    await openDialog();
    await userEvent.click(screen.getByTestId("confirm-abandon-season"));
    expect(patchStored).not.toHaveBeenCalled();
  });

  it("stays open and says so when it fails", async () => {
    vi.mocked(getDb).mockRejectedValue(new Error("db down"));
    await openDialog();
    await userEvent.click(screen.getByTestId("confirm-abandon-season"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/try again/i);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByTestId("abandon-season-button"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
