import * as React from "react";

import { patchStored } from "@feat/league/utils/seasonLock";
import { sendEvent } from "@shared/utils/analytics";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@storage/db";

import AbandonSeasonButton from "./index";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@feat/league/utils/seasonLock", () => ({ patchStored: vi.fn() }));
vi.mock("@storage/db", () => ({ getDb: vi.fn() }));

const season = {
  preset: "mini",
  seasonLength: "sprint",
  leagues: [{ teamIds: ["a", "b"] }],
  currentGameDay: 0,
};

const openDialog = async () => {
  render(<AbandonSeasonButton season={{ id: "s_1", name: "Spring" }} />);
  await userEvent.click(screen.getByTestId("abandon-season-button"));
  expect(screen.getByRole("alertdialog", { name: /Abandon 'Spring'/ })).toBeInTheDocument();
};

describe("AbandonSeasonButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(patchStored).mockResolvedValue(true);
    // jsdom does not implement modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    vi.mocked(getDb).mockResolvedValue({
      seasons: { findOne: () => ({ exec: async () => season }) },
    } as unknown as Awaited<ReturnType<typeof getDb>>);
  });

  it("abandons an active season only after the confirmation", async () => {
    await openDialog();
    expect(patchStored).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("confirm-abandon-season"));

    expect(patchStored).toHaveBeenCalledWith(
      season,
      expect.objectContaining({ status: "abandoned" }),
      expect.any(Function),
    );
    // The season may have finished in the meantime; a champion must not be thrown away.
    const onlyIf = vi.mocked(patchStored<{ status: string }>).mock.calls[0][2]!;
    expect(onlyIf({ status: "active" })).toBe(true);
    expect(onlyIf({ status: "complete" })).toBe(false);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(vi.mocked(sendEvent).mock.calls).toEqual([
      ["league_abandoned", { teams: 2, games: expect.any(Number), played_percent: 0 }],
    ]);
  });

  it("says so when the season has already ended in another tab", async () => {
    vi.mocked(patchStored).mockResolvedValue(false);
    await openDialog();
    await userEvent.click(screen.getByTestId("confirm-abandon-season"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already ended/i);
    expect(sendEvent).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("changes nothing on Keep playing", async () => {
    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(patchStored).not.toHaveBeenCalled();
  });

  it("stays open and says so when it fails", async () => {
    vi.mocked(getDb).mockRejectedValue(new Error("db down"));
    await openDialog();
    await userEvent.click(screen.getByTestId("confirm-abandon-season"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/try again/i);

    await userEvent.click(screen.getByRole("button", { name: "Keep playing" }));
    await userEvent.click(screen.getByTestId("abandon-season-button"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
