import "fake-indexeddb/auto";

import * as React from "react";

import { scheduledTimeOfDay, type TimeOfDay } from "@blipit/league";
import type { ContextValue } from "@feat/gameplay/context/index";
import { GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import type { NewGame } from "@feat/gameplay/context/newEngine";
import { NewEngineGameContext, throwPitch } from "@feat/gameplay/context/newEngine";
import { newEngine } from "@feat/gameplay/engineAdapter";
import { readSeasonGameProgress } from "@feat/leagues/storage/seasonGameProgress";
import { forgetLeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { askToKeepGame } from "@shared/utils/keepGame";
import { act, render, waitFor } from "@testing-library/react";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { removeStoredDoc } from "@storage/storedDocs";
import { createTestDb } from "@test/helpers/db";
import { makeNewEngineTeams, WATCHING } from "@test/helpers/newEngine";

import { EngineGameStore } from "../storage/engineGameStore";
import { type NewGameKeeper, useNewGameKeeper } from "./useNewGameKeeper";

const disk = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: async () => disk.db,
}));

const ID = "test-game";
const MANAGEMENT = { strategy: "balanced", managedTeam: 0, managerMode: true } as const;
const NAME = { name: "Visitors vs Hosts", seed: "a1", createdAt: 5 };

let db: BallgameDb;
let open: { unmount: () => void }[] = [];

beforeEach(async () => {
  sessionStorage.clear();
  db = await createTestDb(getRxStorageMemory());
  disk.db = db;
});

afterEach(async () => {
  for (const page of open) page.unmount();
  open = [];
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  vi.restoreAllMocks();
  await db.close();
});

/** The game page without its controls and clock. */
const openPage = () => {
  const now = {} as { ctx: ContextValue; keeper: NewGameKeeper; game: NewGame | null };
  const Page: React.FunctionComponent = () => {
    now.ctx = useGameContext();
    now.game = React.useContext(NewEngineGameContext);
    now.keeper = useNewGameKeeper(MANAGEMENT);
    return null;
  };
  const { unmount } = render(
    <GameProviderWrapper newEngine={newEngine}>
      <Page />
    </GameProviderWrapper>,
  );
  open.push({ unmount });
  const send = (action: Parameters<ContextValue["dispatch"]>[0]) =>
    act(async () => now.ctx.dispatch(action));
  return {
    now,
    unmount,
    send,
    start: async (gameInstanceId = ID, seasonGameId?: string, timeOfDay?: TimeOfDay) => {
      const payload = { ...makeNewEngineTeams(), newEngineSeed: 1, gameInstanceId, timeOfDay };
      await send({ type: "setTeams", payload });
      await act(async () => now.keeper.begin({ ...NAME, seasonGameId }));
    },
    pitches: async (count: number, choices = {}) => {
      for (let i = 0; i < count && !now.ctx.gameOver; i++)
        await send(throwPitch({ ...WATCHING, ...choices }));
    },
    view: () => now.game!.view,
    open: async (save: Parameters<NewGameKeeper["open"]>[0] = { id: ID }) => {
      let opened!: Awaited<ReturnType<NewGameKeeper["open"]>>;
      await act(async () => {
        opened = await now.keeper.open(save);
      });
      return opened;
    },
  };
};

const stored = async () => (await EngineGameStore.read(ID))?.body.app.view;

describe("useNewGameKeeper", () => {
  it("lists a game as a save from its first moment", async () => {
    const page = openPage();
    await page.start();
    await waitFor(async () =>
      expect(await SaveStore.listSaves()).toMatchObject([
        {
          ...NAME,
          name: "Visitors vs Hosts · Inning 1",
          id: ID,
          onNewEngine: true,
          homeTeamId: "home",
          setup: MANAGEMENT,
        },
      ]),
    );
  });

  it("keeps a league game for its schedule, without taking the place of a save", async () => {
    localStorage.clear();
    const store = vi.spyOn(SaveStore, "storeEngineGame");
    let page = openPage();
    await page.start(ID, ID, scheduledTimeOfDay(NAME.seed));
    expect(await page.now.keeper.saveNow()).toBe(ID);
    // The season's pages know of it before the first pitch.
    expect(readSeasonGameProgress(ID)).toMatchObject({ engineGame: { name: NAME.name } });
    await page.pitches(30);
    const before = page.view();
    page.unmount();
    expect(store).not.toHaveBeenCalled();
    expect(await SaveStore.listSaves()).toEqual([]);
    expect(readLeftGame()).toBeNull();
    expect((await EngineGameStore.read(ID))?.seasonGameId).toBe(ID);

    const left = readSeasonGameProgress(ID)!;
    expect(left.stateSnapshot.state.pitchKey).toBe(before.pitchKey);
    page = openPage();
    expect(await page.open({ ...left, id: ID })).toMatchObject({
      ok: true,
      labels: { setup: { seasonGameId: ID } },
    });
    expect(page.view()).toEqual(before);
  });

  it("goes on with a league game at its time on the schedule, whatever was stored", async () => {
    const onSchedule = scheduledTimeOfDay(NAME.seed);
    const other = onSchedule === "sunset" ? "day" : "sunset";
    let page = openPage();
    await page.start(ID, ID, other);
    await page.pitches(3);
    expect(await page.now.keeper.saveNow()).toBe(ID);
    page.unmount();
    expect((await stored())?.timeOfDay).toBe(other);
    const left = readSeasonGameProgress(ID)!;
    page = openPage();
    expect(await page.open({ ...left, id: ID })).toMatchObject({ ok: true });
    expect(page.view().timeOfDay).toBe(onSchedule);
  });

  it("goes on from the same pitch after leaving, to the same end as a game never left", async () => {
    const neverLeft = openPage();
    await neverLeft.start("other");
    await neverLeft.pitches(2000);

    let page = openPage();
    await page.start();
    for (const count of [1, 60, 90]) {
      await page.pitches(count);
      const before = page.view();
      page.unmount();
      forgetLeftGame();
      page = openPage();
      expect(await page.open()).toMatchObject({ ok: true, labels: NAME });
      expect(page.view()).toEqual(before);
    }
    await page.pitches(2000);
    expect(page.view()).toEqual({ ...neverLeft.view(), gameInstanceId: ID });

    // Every half inning got stored on the way, so the events are not needed once it is counted.
    const keeper = page.now.keeper.current()!;
    expect(await keeper.flush()).toBe(true);
    const events = () => db.engineEvents.find({ selector: { gameId: ID } }).exec();
    expect(await events()).not.toEqual([]);
    await keeper.settle();
    expect((await EngineGameStore.read(ID))?.status).toBe("settled");
    expect((await EngineGameStore.read(ID))?.body.eventsKept).toBeUndefined();
    expect(await events()).toEqual([]);
  }, 60_000);

  it("shows a finished game again, and says whether its result was counted", async () => {
    const page = openPage();
    await page.start();
    await page.pitches(2000);
    const end = page.view();
    page.unmount();

    const again = openPage();
    expect(await again.open()).toMatchObject({ ok: true, settled: false });
    expect(again.view()).toEqual(end);
    await again.pitches(1);
    expect(again.view()).toEqual(end);
    await again.now.keeper.current()!.settle();
    expect(await again.open()).toMatchObject({ ok: true, settled: true });
  });

  it("goes on from where the page went away, also when the database didn't hear of it", async () => {
    const page = openPage();
    await page.start();
    await page.pitches(3);
    await act(async () => void (await page.now.keeper.saveNow()));
    vi.spyOn(EngineGameStore, "keep").mockRejectedValue(new Error("cut off"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await page.pitches(5);
    const before = page.view();
    window.dispatchEvent(new Event("pagehide"));
    page.unmount();
    vi.mocked(EngineGameStore.keep).mockRestore();
    expect((await stored())?.pitchKey).toBeLessThan(before.pitchKey);

    const again = openPage();
    expect(await again.open(readLeftGame()!)).toMatchObject({ ok: true });
    expect(again.view()).toEqual(before);
  });

  it("opens a game that never reached the database, but not one that was deleted", async () => {
    vi.spyOn(EngineGameStore, "create").mockRejectedValue(new Error("cut off"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const page = openPage();
    await page.start();
    await page.pitches(4);
    const before = page.view();
    page.unmount();
    expect(readLeftGame()?.engineGame).toMatchObject({ stored: false, name: NAME.name });
    vi.mocked(EngineGameStore.create).mockRestore();

    const again = openPage();
    expect(await again.open(readLeftGame()!)).toMatchObject({ ok: true, labels: NAME });
    expect(again.view()).toEqual(before);
    await again.pitches(1);
    again.unmount();
    await waitFor(async () => expect(await stored()).toBeDefined());
    const left = readLeftGame()!;
    await SaveStore.deleteSave(ID);
    expect(await openPage().open(left)).toEqual({ ok: false, why: "missing" });
  });

  it("stores an answer before its result shows", async () => {
    const page = openPage();
    await page.start();
    const decisionValues = { ...WATCHING.decisionValues, stealMinOfferPct: 0 };
    const managing = { managerMode: true, decisionValues };
    for (let i = 0; i < 600 && page.view().pendingDecision?.kind !== "steal"; i++) {
      if (page.view().pendingDecision) await page.send({ type: "skip_decision" });
      await page.pitches(1, managing);
    }
    const asked = page.view();
    expect(asked.pendingDecision?.kind).toBe("steal");
    // At this speed a game is stored once a second, which is as long as waitFor waits by itself.
    await waitFor(async () => expect(await stored()).toEqual(asked), { timeout: 5_000 });

    let finishWrite = () => {};
    const keep = EngineGameStore.keep;
    const slow = vi.spyOn(EngineGameStore, "keep").mockImplementation(async (...args) => {
      await new Promise<void>((resolve) => (finishWrite = resolve));
      return keep(...args);
    });
    await page.send({ type: "steal_attempt", payload: asked.pendingDecision });
    await waitFor(() => expect(slow).toHaveBeenCalled());
    expect(page.view().pendingDecision).toBeNull();
    // Neither does the next pitch of a game at Instant speed.
    await page.pitches(2, managing);
    expect(page.view().pitchKey).toBe(asked.pitchKey);
    slow.mockRestore();
    await act(async () => finishWrite());
    await waitFor(() => expect(page.view().pitchKey).toBe(asked.pitchKey + 1));
  });

  it.each(["an exhibition", "a league"])(
    "tells an update whether %s game was kept, in either of its two places",
    async (kind) => {
      localStorage.clear();
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const page = openPage();
      await page.start(ID, kind === "a league" ? ID : undefined);
      await page.now.keeper.saveNow();
      const ask = async () => {
        let isKept = false;
        await act(async () => void (isKept = await askToKeepGame()));
        return isKept;
      };
      const fail = () => {
        throw new Error("full");
      };
      expect(await ask()).toBe(true);
      const browser = [sessionStorage, localStorage].map((storage) =>
        vi.spyOn(storage, "setItem").mockImplementation(fail),
      );
      await page.pitches(1);
      expect(await ask()).toBe(true);
      const database = vi.spyOn(EngineGameStore, "keep").mockImplementation(async () => fail());
      await page.pitches(1);
      expect(await ask()).toBe(false);
      for (const storage of browser) storage.mockRestore();
      expect(await ask()).toBe(true);
      database.mockRestore();
    },
  );

  it("says when a game can't be stored, and when it can again", async () => {
    const page = openPage();
    await page.start();
    await page.now.keeper.saveNow();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(EngineGameStore, "keep").mockRejectedValue(new Error("full"));
    await page.pitches(2);
    let id: string | null = "";
    await act(async () => void (id = await page.now.keeper.saveNow()));
    expect(id).toBeNull();
    expect(page.now.keeper.notSaved).toBe("failed");
    vi.mocked(EngineGameStore.keep).mockRestore();
    await page.pitches(1);
    await act(async () => void (id = await page.now.keeper.saveNow()));
    expect(id).toBe(ID);
    expect(page.now.keeper.notSaved).toBeNull();
  });

  it("stores a game that takes the place of a save which another tab deleted", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const setup = { homeTeamId: "h", awayTeamId: "a", seed: "1", setup: {} as never };
    for (const id of ["save_1", "save_2", "save_3"]) await SaveStore.createSave(setup, { id });
    // This tab has seen the save, and doesn't hear that it is gone.
    const seen = await db.saves.findOne("save_1").exec();
    vi.spyOn(db.saves, "findOne").mockReturnValue({ exec: async () => seen } as never);
    await removeStoredDoc(db.saves, "save_1", {});

    const page = openPage();
    await page.start();
    await page.pitches(20);
    await act(async () => void (await page.now.keeper.saveNow()));
    expect(page.now.keeper.notSaved).toBeNull();
    expect(await stored()).toEqual(page.view());
  });

  it("leaves a deleted game deleted until the player saves it again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const page = openPage();
    await page.start();
    await page.pitches(30);
    await page.now.keeper.saveNow();
    await SaveStore.deleteSave(ID);
    await page.pitches(1);
    await waitFor(() => expect(page.now.keeper.notSaved).toBe("deleted"), { timeout: 3000 });
    expect(await stored()).toBeUndefined();
    window.dispatchEvent(new Event("pagehide"));
    expect(readLeftGame()).toBeNull();
    expect(await askToKeepGame()).toBe(false);

    await act(async () => void (await page.now.keeper.saveNow()));
    expect(await stored()).toEqual(page.view());
    expect(page.now.keeper.notSaved).toBeNull();
  });

  it.each([
    { when: "while the game stands still", pitches: 30 },
    { when: "after the game", pitches: 2000 },
  ])(
    "saves a deleted game again $when",
    async ({ pitches }) => {
      const page = openPage();
      await page.start();
      await page.pitches(pitches);
      await page.now.keeper.saveNow();
      await SaveStore.deleteSave(ID);
      let id: string | null = null;
      await act(async () => void (id = await page.now.keeper.saveNow()));
      expect(id).toBe(ID);
      expect(await stored()).toEqual(page.view());
    },
    30_000,
  );

  it("settles the game that was counted, not the one opened meanwhile", async () => {
    const other = openPage();
    await other.start("other");
    await other.pitches(5);
    other.unmount();

    const page = openPage();
    await page.start();
    await page.pitches(2000);
    const counted = page.now.keeper.current()!;
    await counted.flush();
    await page.open({ id: "other" });
    await counted.settle();
    expect((await EngineGameStore.read(ID))?.status).toBe("settled");
    await page.pitches(20);
    await act(async () => void (await page.now.keeper.saveNow()));
    expect((await EngineGameStore.read("other"))?.body.app.view).toEqual(page.view());
  });

  it("stores the game before when another one is opened, and keeps it when that fails", async () => {
    const first = openPage();
    await first.start("first");
    await first.pitches(5);
    first.unmount();

    const page = openPage();
    await page.start();
    await page.pitches(7);
    const before = page.view();
    expect(await page.open({ id: "gone" })).toEqual({ ok: false, why: "missing" });
    expect(page.view()).toBe(before);
    await page.pitches(1);
    const left = page.view();
    await page.open({ id: "first" });
    expect(page.view().gameInstanceId).toBe("first");
    await waitFor(async () => expect(await stored()).toEqual(left));
  });
});
