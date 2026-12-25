import "fake-indexeddb/auto";

import * as React from "react";

import { makeSaveStore } from "@feat/saves/storage/saveStore";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { GameSetup, SaveRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import SaveLimitNotice from "./index";

vi.mock("@shared/hooks/useCustomTeams", () => ({ useCustomTeams: () => ({ teams: [] }) }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

const setup = { homeTeamId: "h", awayTeamId: "a", seed: "s", setup: {} } as unknown as GameSetup;

let db: BallgameDb;

/** Creates a save last played at the given time. */
const addSave = async (name: string, updatedAt: number) => {
  const id = await makeSaveStore(() => Promise.resolve(db)).createSave(setup, { name });
  await db.saves.findOne(id).patch({ updatedAt });
  return id;
};

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
});

afterEach(() => db.close());

describe("SaveLimitNotice", () => {
  it("appears only once another save would delete one, and opens the saves", async () => {
    await addSave("Oldest", 1);
    await addSave("Middle", 2);
    const onOpenSaves = vi.fn();
    render(<SaveLimitNotice onOpenSaves={onOpenSaves} />);
    // Wait for the saves to have been read, so that "no notice" means something.
    await db.saves.find().exec();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId("save-limit-notice")).not.toBeInTheDocument();

    await addSave("Newest", 3);

    expect(await screen.findByRole("alert")).toHaveTextContent(/Starting this game deletes Oldest/);
    expect(screen.getByRole("alert")).toHaveTextContent(/delete a different save first/i);
    expect(screen.getByRole("alert")).not.toHaveTextContent(/export/i);
    await userEvent.click(screen.getByTestId("save-limit-open-saves"));
    expect(onOpenSaves).toHaveBeenCalled();
  });

  it("says how many saves to delete when there are more than the limit", async () => {
    await addSave("Oldest", 1);
    // Saves that came from files, in versions that could load those, were never limited.
    const oldest = (await db.saves.findOne().exec())!.toJSON();
    for (const [i, name] of ["Second", "Third", "Fourth", "Fifth"].entries())
      await db.saves.insert({
        ...oldest,
        id: `save_extra_${i}`,
        name,
        updatedAt: 2 + i,
      } as SaveRecord);
    render(<SaveLimitNotice onOpenSaves={vi.fn()} />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/deletes Oldest/);
    expect(alert).toHaveTextContent(/delete 3 other saves first/);

    const store = makeSaveStore(() => Promise.resolve(db));
    await store.deleteSave("save_extra_3");
    await waitFor(() => expect(alert).toHaveTextContent(/delete 2 other saves first/));
    await store.deleteSave("save_extra_2");
    await waitFor(() => expect(alert).toHaveTextContent(/delete a different save first/));
    await store.deleteSave("save_extra_1");
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());

    // What the notice promised: with those three gone, a new game deletes none.
    await store.createSave(setup, { name: "New" });
    expect((await store.listSaves()).map(({ name }) => name)).toEqual(["New", "Second", "Oldest"]);
  });

  it("names the right save when the game just left is saved late", async () => {
    const justPlayed = await addSave("Just played", 1);
    await addSave("Second", 2);
    await addSave("Third", 3);
    render(<SaveLimitNotice onOpenSaves={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/deletes Just played/);

    await db.saves.findOne(justPlayed).patch({ updatedAt: 4 });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/deletes Second/));
  });
});
