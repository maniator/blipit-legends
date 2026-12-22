import * as React from "react";

import { SaveStore } from "@feat/saves/storage/saveStore";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SaveRecord } from "@storage/types";

import SaveLimitNotice from "./index";

vi.mock("@shared/hooks/useCustomTeams", () => ({ useCustomTeams: () => ({ teams: [] }) }));

const save = (name: string, updatedAt: number) => ({ id: name, name, updatedAt }) as SaveRecord;

const renderWith = async (saves: SaveRecord[]) => {
  vi.spyOn(SaveStore, "listSaves").mockResolvedValue(saves);
  const onOpenSaves = vi.fn();
  await act(async () => {
    render(<SaveLimitNotice onOpenSaves={onOpenSaves} />);
  });
  return onOpenSaves;
};

afterEach(() => vi.restoreAllMocks());

describe("SaveLimitNotice", () => {
  it("stays hidden while there is room for another save", async () => {
    await renderWith([save("Newer", 2), save("Older", 1)]);
    expect(screen.queryByTestId("save-limit-notice")).not.toBeInTheDocument();
  });

  it("names the save that the next game deletes, and opens the saves", async () => {
    const onOpenSaves = await renderWith([save("Newest", 3), save("Middle", 2), save("Oldest", 1)]);

    expect(screen.getByRole("alert")).toHaveTextContent(/Starting this game deletes Oldest/);
    await userEvent.click(screen.getByTestId("save-limit-open-saves"));
    expect(onOpenSaves).toHaveBeenCalled();
  });
});
