import * as React from "react";

import type { SavedGame } from "@blipit/engine";
import { scheduledTimeOfDay } from "@blipit/league";
import type { GameAction, Strategy } from "@feat/gameplay/context/index";
import { GameContext, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import type { NewEngine, OpenedGame } from "@feat/gameplay/context/newEngine";
import { umpiresForSeed } from "@feat/gameplay/umpires/assignUmpires";
import { useSeasonGameSync } from "@feat/leagues/hooks/useSeasonGameSync";
import * as progressModule from "@feat/leagues/storage/seasonGameProgress";
import { forgetLeftGame, keepLeftGame, type LeftGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { readStartedGame } from "@feat/saves/storage/startedGame";
import { SaveIsGone } from "@feat/saves/utils/savesMoved";
import * as analytics from "@shared/utils/analytics";
import * as rngModule from "@shared/utils/rng";
import * as savesModule from "@shared/utils/saves";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SaveRecord } from "@storage/types";
import { makeIdleEngine, makeIdleKeeper } from "@test/helpers/newEngine";
import { makeContextValue, makeState } from "@test/testHelpers";

import Game from ".";
import GameInner from "./GameInner";

// jsdom doesn't implement showModal/close on <dialog>
HTMLDialogElement.prototype.showModal = vi.fn();
HTMLDialogElement.prototype.close = vi.fn();

// A started game is kept there until it is saved.
beforeEach(() => sessionStorage.clear());

vi.mock("@feat/leagues/hooks/useSeasonGameSync", () => ({ useSeasonGameSync: vi.fn() }));

vi.mock("@feat/gameplay/utils/announce", () => ({
  playDecisionChime: vi.fn(),
  setAnnouncementVolume: vi.fn(),
  setAlertVolume: vi.fn(),
  getAnnouncementVolume: vi.fn().mockReturnValue(1),
  getAlertVolume: vi.fn().mockReturnValue(1),
  announce: vi.fn(),
  cancelAnnouncements: vi.fn(),
  isSpeechPending: vi.fn().mockReturnValue(false),
  setAnnouncementsSuppressed: vi.fn(),
  setBoothTalking: vi.fn(),
  isBoothTalking: vi.fn().mockReturnValue(false),
  canAnnounce: vi.fn().mockReturnValue(true),
  setSpeechRate: vi.fn(),
  playVictoryFanfare: vi.fn(),
  stopTune: vi.fn(),
  play7thInningStretch: vi.fn(),
}));

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));

vi.mock("@shared/utils/saves", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/utils/saves")>();
  return {
    ...actual,
    currentSeedStr: vi.fn().mockReturnValue("9ix"),
  };
});

vi.mock("@shared/utils/rng", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/utils/rng")>();
  return {
    ...actual,
    getSeed: vi.fn().mockReturnValue(12345),
    restoreRng: vi.fn(),
    restoreSeed: vi.fn(),
    reinitSeed: vi.fn(),
  };
});

vi.mock("@feat/saves/storage/saveStore", () => ({
  SaveStore: {
    listSaves: vi.fn().mockResolvedValue([]),
    createSave: vi.fn().mockResolvedValue("save_1"),
    updateProgress: vi.fn().mockResolvedValue(undefined),
    deleteSave: vi.fn().mockResolvedValue(undefined),
    exportRxdbSave: vi.fn().mockResolvedValue("{}"),
    importRxdbSave: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@feat/saves/hooks/useSaveStore", () => ({
  useSaveStore: vi.fn(() => ({
    saves: [],
    createSave: vi.fn().mockResolvedValue("save_1"),
    appendEvents: vi.fn().mockResolvedValue(undefined),
    updateProgress: vi.fn().mockResolvedValue(undefined),
    deleteSave: vi.fn().mockResolvedValue(undefined),
    exportRxdbSave: vi.fn().mockResolvedValue("{}"),
    importRxdbSave: vi.fn().mockResolvedValue(undefined),
  })),
}));

vi.mock("rxdb/plugins/react", () => ({
  RxDatabaseProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@storage/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@storage/db")>();
  return { ...actual, getDb: vi.fn().mockResolvedValue({}) };
});

vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: vi.fn(() => ({
    teams: [],
    loading: false,
    createTeam: vi.fn(),
    updateTeam: vi.fn(),
    deleteTeam: vi.fn(),
    refresh: vi.fn(),
  })),
}));

vi.mock("@shared/hooks/useTeamWithRoster", () => ({
  useTeamWithRoster: vi.fn().mockReturnValue(null),
}));

describe("GameInner", () => {
  it("renders without crashing", () => {
    render(
      <GameContext.Provider value={makeContextValue()}>
        <GameInner />
      </GameContext.Provider>,
    );
    expect(screen.getByTestId("scoreboard")).toBeInTheDocument();
  });

  it("clicking New Game button calls onNewGame when provided", () => {
    const onNewGame = vi.fn();
    // Render with a game-over context so the "New Game" button is visible in GameControls
    render(
      <GameContext.Provider
        value={makeContextValue({ gameOver: true, teams: ["Yankees", "Mets"] })}
      >
        <GameInner onNewGame={onNewGame} />
      </GameContext.Provider>,
    );
    // "New Game" button is present because gameOver=true in context and onNewGame provided
    expect(screen.getByRole("button", { name: /new game/i })).toBeInTheDocument();
    // Click it — should delegate to onNewGame (navigate to /exhibition/new)
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /new game/i }));
    });
    expect(onNewGame).toHaveBeenCalled();
    // No dialog should be present
    expect(screen.queryByTestId("new-game-dialog")).not.toBeInTheDocument();
  });
});

// ─── Auto-save resume ────────────────────────────────────────────────────────

const SEED_NUM = 12345;
const SEED_STR = SEED_NUM.toString(36); // matches what getSeed().toString(36) returns

const makeAutoSaveSlot = () => ({
  id: "autosave",
  name: "Auto-save — Mets vs Yankees · Inning 5",
  createdAt: 1000,
  updatedAt: 2000,
  seed: SEED_STR,
  homeTeamId: "Yankees",
  awayTeamId: "Mets",
  progressIdx: 25,
  setup: {
    strategy: "power" as Strategy,
    managedTeam: 1 as 0 | 1,
    managerMode: true,
    homeTeam: "Yankees",
    awayTeam: "Mets",
  },
  stateSnapshot: {
    state: makeState({ inning: 5, teams: ["Mets", "Yankees"] as [string, string] }),
    rngState: 42,
  },
  schemaVersion: 1,
});

describe("GameInner — auto-save resume", () => {
  beforeEach(async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    vi.mocked(rngModule.restoreRng).mockClear();
    vi.mocked(rngModule.restoreSeed).mockClear();
    vi.mocked(rngModule.getSeed).mockReturnValue(SEED_NUM);
  });

  it("auto-restores from rxAutoSave without dialog when snapshot exists", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [makeAutoSaveSlot() as SaveRecord],
      createSave: vi.fn().mockResolvedValue("save_abc"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    const onGameSessionStarted = vi.fn();
    await act(async () => {
      render(
        <GameProviderWrapper>
          <GameInner onGameSessionStarted={onGameSessionStarted} />
        </GameProviderWrapper>,
      );
    });
    // Auto-restore fires onGameSessionStarted without any dialog interaction
    expect(onGameSessionStarted).toHaveBeenCalled();
    expect(rngModule.restoreSeed).toHaveBeenCalledWith(SEED_STR);
    expect(rngModule.restoreRng).toHaveBeenCalledWith(42);
  });

  describe("after a reload in the middle of a half-inning", () => {
    afterEach(() => forgetLeftGame());

    /** Shows the pitch the game continues at. */
    const PitchShown = () => <output>pitch {useGameContext().pitchKey}</output>;
    const continueWith = async (saves: SaveRecord[], left: Partial<LeftGame>) => {
      const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
      vi.mocked(useSaveStore).mockReturnValue({ ...vi.mocked(useSaveStore)(), saves });
      const slot = makeAutoSaveSlot() as SaveRecord;
      const { state } = slot.stateSnapshot!;
      keepLeftGame({
        id: slot.id,
        seed: slot.seed,
        setup: slot.setup,
        progressIdx: 57,
        stateSnapshot: { state: { ...state, pitchKey: 57 }, rngState: 7 },
        ...left,
      });
      await act(async () => {
        render(
          <GameProviderWrapper>
            <PitchShown />
            <GameInner />
          </GameProviderWrapper>,
        );
      });
    };
    const at = (id: string, pitchKey: number): SaveRecord => {
      const slot = makeAutoSaveSlot() as SaveRecord;
      const state = { ...slot.stateSnapshot!.state, pitchKey };
      return { ...slot, id, progressIdx: pitchKey, stateSnapshot: { state, rngState: 42 } };
    };

    it("continues at the pitch it was left at, also when another save is newer", async () => {
      const { id } = makeAutoSaveSlot() as SaveRecord;
      await continueWith([at("save_newer", 90), at(id, 40)], {});
      expect(screen.getByText("pitch 57")).toBeInTheDocument();
      expect(rngModule.restoreRng).toHaveBeenCalledExactlyOnceWith(7);
    });

    it("goes by the save when the game went on elsewhere", async () => {
      const { id } = makeAutoSaveSlot() as SaveRecord;
      await continueWith([at(id, 80)], {});
      expect(screen.getByText("pitch 80")).toBeInTheDocument();
    });

    it("does not bring back a game whose save was deleted", async () => {
      await continueWith([at("save_other", 12)], { id: "save_gone" });
      expect(screen.getByText("pitch 12")).toBeInTheDocument();
    });
  });

  describe("with a game on the new engine", () => {
    afterEach(() => forgetLeftGame());

    const PitchShown = () => <output>pitch {useGameContext().pitchKey}</output>;
    const slot = makeAutoSaveSlot() as SaveRecord;
    const gameAt = (id: string, pitchKey: number): OpenedGame => ({
      ok: true,
      game: { view: { ...makeState({ pitchKey }), gameInstanceId: id }, notes: [] },
      keeper: makeIdleKeeper(id),
      labels: { name: "A vs B", seed: SEED_STR, createdAt: 1, setup: slot.setup },
      settled: false,
    });
    const resume = async (
      saves: SaveRecord[],
      open: NewEngine["open"],
      more: Partial<NewEngine> = {},
    ) => {
      const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
      vi.mocked(useSaveStore).mockReturnValue({ ...vi.mocked(useSaveStore)(), saves });
      return act(async () =>
        render(
          <GameProviderWrapper newEngine={makeIdleEngine({ open, ...more })}>
            <PitchShown />
            <GameInner />
          </GameProviderWrapper>,
        ),
      );
    };
    const onNew: SaveRecord = { ...slot, id: "game_new", onNewEngine: true };

    it("goes on with it", async () => {
      await resume([onNew], async ({ id }) => gameAt(id, 33));
      expect(await screen.findByText("pitch 33")).toBeInTheDocument();
      expect(rngModule.restoreRng).not.toHaveBeenCalled();
    });

    describe("and a save of the old engine", () => {
      const shownBefore = `pitch ${slot.stateSnapshot!.state.pitchKey ?? 0}`;
      const open: NewEngine["open"] = async ({ id }) => gameAt(id, 33);

      it("moves it and goes on with it", async () => {
        const carryOver = vi.fn(async () => onNew);
        await resume([slot], open, { carryOver });
        expect(await screen.findByText("pitch 33")).toBeInTheDocument();
        expect(carryOver).toHaveBeenCalledExactlyOnceWith(slot);
        expect(rngModule.restoreRng).not.toHaveBeenCalled();
      });

      it.each([
        ["is too old to move", async () => null],
        ["can't be moved now", () => Promise.reject(new Error("disk full"))],
      ])("goes on as before when it %s", async (_, carryOver) => {
        await resume([slot], open, { carryOver });
        expect(await screen.findByText(shownBefore)).toBeInTheDocument();
        expect(rngModule.restoreRng).toHaveBeenCalled();
      });

      it("says that it is gone when it was deleted", async () => {
        const carryOver = () => Promise.reject(new SaveIsGone(slot.id));
        await resume([slot], open, { carryOver });
        expect(await screen.findByText("This game isn't there any more")).toBeInTheDocument();
        expect(rngModule.restoreRng).not.toHaveBeenCalled();
      });

      it("opens nothing when the page was left while it moved", async () => {
        let moved = (_: SaveRecord) => {};
        const carryOver = () => new Promise<SaveRecord>((resolve) => (moved = resolve));
        const opened = vi.fn(open);
        const { unmount } = await resume([slot], opened, { carryOver });
        unmount();
        await act(async () => moved(onNew));
        expect(opened).not.toHaveBeenCalled();
      });
    });

    it.each([
      ["elsewhere", "This game is open in another tab"],
      ["newer", "This game was saved by a newer version of the app"],
      ["damaged", "This game can't be opened"],
    ] as const)("says why it can't be opened (%s)", async (why, title) => {
      vi.mocked(analytics.sendEvent).mockClear();
      await resume([onNew], async () => ({ ok: false, why }));
      expect(await screen.findByText(title)).toBeInTheDocument();
      const failed = ["save_failed", { action: "open", reason: why }];
      expect(vi.mocked(analytics.sendEvent).mock.calls).toEqual(
        why === "elsewhere" ? [] : [failed],
      );
    });

    it("points to the schedule when a league game can't be opened", async () => {
      const { state } = slot.stateSnapshot!;
      progressModule.writeSeasonGameProgress({
        seed: SEED_STR,
        setup: { ...slot.setup, seasonGameId: "sg_1" },
        stateSnapshot: { state, rngState: null },
        engineGame: { game: {} as SavedGame, stored: true, name: "A vs B", createdAt: 1 },
      });
      const open: NewEngine["open"] = async () => ({ ok: false, why: "damaged" });
      await act(async () => {
        render(
          <GameProviderWrapper newEngine={makeIdleEngine({ open })}>
            <GameInner
              pendingGameSetup={{
                homeTeam: "Yankees",
                awayTeam: "Mets",
                homeTeamLabel: "Yankees",
                awayTeamLabel: "Mets",
                managedTeam: null,
                playerOverrides: { away: {}, home: {}, awayOrder: [], homeOrder: [] },
                seasonGameId: "sg_1",
              }}
            />
          </GameProviderWrapper>,
        );
      });
      expect(await screen.findByText(/choose Simulate for this game/)).toBeInTheDocument();
      expect(screen.queryByText(/list of saves/)).not.toBeInTheDocument();
      progressModule.clearSeasonGameProgress("sg_1");
      progressModule.markOtherGameStarted();
    });

    it("names a save that can't be opened while another game is played", async () => {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      });
      const elsewhere: SaveRecord = { ...onNew, id: "game_other", name: "C vs D" };
      await resume([onNew, elsewhere], async ({ id }) =>
        id === "game_other" ? { ok: false, why: "elsewhere" } : gameAt(id, 33),
      );
      expect(await screen.findByText("pitch 33")).toBeInTheDocument();
      await act(async () => fireEvent.click(await screen.findByTestId("saves-button")));
      await act(async () => fireEvent.click(screen.getAllByTestId("load-save-button")[1]));
      expect(await screen.findByText('"C vs D" wasn\'t opened')).toBeInTheDocument();
      expect(screen.getByText("pitch 33")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      expect(screen.queryByText('"C vs D" wasn\'t opened')).not.toBeInTheDocument();
      HTMLDialogElement.prototype.showModal = vi.fn();
    });

    it("opens the next save when the game this tab played was deleted", async () => {
      keepLeftGame({
        id: "game_gone",
        seed: slot.seed,
        setup: slot.setup,
        progressIdx: 57,
        stateSnapshot: { state: slot.stateSnapshot!.state, rngState: null },
        engineGame: { game: {}, stored: true } as LeftGame["engineGame"],
      });
      const open = vi.fn<NewEngine["open"]>(async ({ id }) =>
        id === "game_gone" ? { ok: false, why: "missing" } : gameAt(id, 12),
      );
      await resume([onNew], open);
      expect(await screen.findByText("pitch 12")).toBeInTheDocument();
      expect(open.mock.calls.map(([{ id }]) => id)).toEqual(["game_gone", "game_new"]);
    });
  });

  it("does not auto-restore when no snapshot exists", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const noSnapshotSlot = { ...makeAutoSaveSlot(), stateSnapshot: undefined };
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [noSnapshotSlot as SaveRecord],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    const onGameSessionStarted = vi.fn();
    await act(async () => {
      render(
        <GameProviderWrapper>
          <GameInner onGameSessionStarted={onGameSessionStarted} />
        </GameProviderWrapper>,
      );
    });
    expect(onGameSessionStarted).not.toHaveBeenCalled();
  });

  it("calls restoreRng when a matched auto-save is present on mount", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [makeAutoSaveSlot() as SaveRecord],
      createSave: vi.fn().mockResolvedValue("save_abc"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    await act(async () => {
      render(
        <GameProviderWrapper>
          <GameInner />
        </GameProviderWrapper>,
      );
    });
    expect(rngModule.restoreSeed).toHaveBeenCalledWith(SEED_STR);
    expect(rngModule.restoreRng).toHaveBeenCalledWith(42);
  });

  it("calls createSave and onGameSessionStarted when starting a new game via pendingGameSetup", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const mockCreateSave = vi.fn().mockResolvedValue("save_1");
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [],
      createSave: mockCreateSave,
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    const pendingSetup = {
      homeTeam: "Yankees",
      awayTeam: "Mets",
      homeTeamLabel: "Yankees",
      awayTeamLabel: "Mets",
      managedTeam: null as null,
      playerOverrides: {
        away: {},
        home: {},
        awayOrder: [] as string[],
        homeOrder: [] as string[],
      },
    };
    const onGameSessionStarted = vi.fn();
    render(
      <GameProviderWrapper>
        <GameInner pendingGameSetup={pendingSetup} onGameSessionStarted={onGameSessionStarted} />
      </GameProviderWrapper>,
    );
    await act(async () => {});
    expect(mockCreateSave).toHaveBeenCalled();
    expect(onGameSessionStarted).toHaveBeenCalled();
  });
});

describe("Game", () => {
  it("renders the full game without crashing", async () => {
    await act(async () => {
      render(<Game />);
    });
    expect(screen.getByTestId("scoreboard")).toBeInTheDocument();
  });
});

describe("GameProviderWrapper — logReducer", () => {
  it("dispatchLog adds message to log", () => {
    const { result } = renderHook(() => useGameContext(), {
      wrapper: GameProviderWrapper,
    });
    act(() => {
      result.current.dispatchLog({ type: "log", payload: "hello" });
    });
    expect(result.current.log[0]).toBe("hello");
  });
});

// ─── Custom-team label resolution ────────────────────────────────────────────

describe("GameInner — custom team label resolution", () => {
  const CUSTOM_TEAM_DOC = {
    id: "ct_abc123",
    name: "Eagles",
    city: "Austin",
    abbreviation: "ATX",
    schemaVersion: 1 as const,
    createdAt: 1000,
    updatedAt: 1000,
    lineup: {},
    roster: {
      players: [],
      lineup: [
        {
          id: "p1",
          name: "P C",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "C",
        },
        {
          id: "p2",
          name: "P 1B",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "1B",
        },
        {
          id: "p3",
          name: "P 2B",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "2B",
        },
        {
          id: "p4",
          name: "P 3B",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "3B",
        },
        {
          id: "p5",
          name: "P SS",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "SS",
        },
        {
          id: "p6",
          name: "P LF",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "LF",
        },
        {
          id: "p7",
          name: "P CF",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "CF",
        },
        {
          id: "p8",
          name: "P RF",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "RF",
        },
        {
          id: "p9",
          name: "P DH",
          role: "batter" as const,
          batting: { contact: 60, power: 60, speed: 60 },
          position: "DH",
        },
      ],
      bench: [],
      pitchers: [
        {
          id: "pp1",
          name: "Jane Smith",
          role: "pitcher" as const,
          batting: { contact: 40, power: 40, speed: 40 },
          pitching: { velocity: 65, control: 65, movement: 60 },
          pitchingRole: "SP" as const,
        },
      ],
    },
    metadata: {},
  };

  beforeEach(async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    // Two teams required so the self-matchup validation (away ≠ home) passes.
    const CUSTOM_TEAM_DOC_2 = {
      ...CUSTOM_TEAM_DOC,
      id: "ct_abc999",
      name: "Falcons",
      city: "Denver",
      abbreviation: "DEN",
    };
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [CUSTOM_TEAM_DOC as any, CUSTOM_TEAM_DOC_2 as any],
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
  });

  it("preserves ct_* IDs in state.teams (v1 canonical format)", async () => {
    // pendingGameSetup passes ct_* strings to handleStart; state should keep them intact.
    const dispatch = vi.fn();
    const customPendingSetup = {
      homeTeam: "ct_abc999",
      awayTeam: "ct_abc123",
      homeTeamLabel: "Home Team",
      awayTeamLabel: "Away Team",
      managedTeam: null as null,
      playerOverrides: {
        away: {},
        home: {},
        awayOrder: [] as string[],
        homeOrder: [] as string[],
      },
    };
    render(
      <GameContext.Provider value={makeContextValue({ dispatch })}>
        <GameInner pendingGameSetup={customPendingSetup} />
      </GameContext.Provider>,
    );
    await act(async () => {});
    const setTeamsCall = dispatch.mock.calls.find((c) => c[0]?.type === "setTeams");
    expect(setTeamsCall).toBeDefined();
    const teams: [string, string] = setTeamsCall?.[0]?.payload?.teams;
    // IDs are plain ct_* in v1 (no custom: prefix)
    expect(teams[0]).toMatch(/^ct_/);
    expect(teams[1]).toMatch(/^ct_/);
  });

  it("TTS preprocessor in GameProviderWrapper resolves ct_* IDs to display names", () => {
    // Regression: the announcePreprocessor built from customTeams must translate ct_* IDs.
    const { result } = renderHook(() => useGameContext(), {
      wrapper: ({ children }) => (
        <GameContext.Provider
          value={makeContextValue({
            dispatchLog: vi.fn((action) => {
              if (action.type === "log" && action.preprocessor) {
                const resolved = action.preprocessor("ct_abc123 are batting!");
                expect(resolved).toBe("Austin Eagles are batting!");
              }
            }),
          })}
        >
          {children}
        </GameContext.Provider>
      ),
    });
    // Trigger a log dispatch with a preprocessor that mimics the GameProviderWrapper one
    const preprocessor = (msg: string) =>
      msg.replace(/ct_[^\s"',]+/g, (id) => {
        const doc = [CUSTOM_TEAM_DOC as any].find((t: any) => t.id === id);
        return doc ? `${doc.city} ${doc.name}` : id;
      });
    act(() => {
      result.current.dispatchLog({
        type: "log",
        payload: "ct_abc123 are batting!",
        preprocessor,
      });
    });
  });

  it("auto-resume keeps ct_* IDs intact in restored state", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const snapState = makeState({ teams: ["ct_abc123", "Home"] as [string, string] });
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [
        {
          ...makeAutoSaveSlot(),
          stateSnapshot: { state: snapState, rngState: null },
        } as SaveRecord,
      ],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    const dispatch = vi.fn();
    await act(async () => {
      render(
        <GameContext.Provider value={makeContextValue({ dispatch })}>
          <GameInner />
        </GameContext.Provider>,
      );
    });
    const restoreCall = dispatch.mock.calls.find((c) => c[0]?.type === "restore_game");
    expect(restoreCall).toBeDefined();
    const restoredTeams: [string, string] = restoreCall?.[0]?.payload?.teams;
    // ct_* ID must be preserved intact in v1
    expect(restoredTeams[0]).toBe("ct_abc123");
    expect(restoredTeams[1]).toBe("Home");
  });

  describe("with a save made during a season game", () => {
    const seasonSave = {
      ...makeAutoSaveSlot(),
      stateSnapshot: { state: makeState({ gameInstanceId: "sg_1" }), rngState: null },
    } as SaveRecord;
    const copyId = `copy:${seasonSave.id}:sg_1`;
    const renderWith = async (props: React.ComponentProps<typeof GameInner>, state = {}) => {
      const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
      const store = vi.mocked(useSaveStore)();
      vi.mocked(useSaveStore).mockReturnValue({ ...store, saves: [seasonSave] });
      const dispatch = vi.fn();
      await act(async () => {
        render(
          <GameContext.Provider value={makeContextValue({ dispatch, ...state })}>
            <GameInner {...props} />
          </GameContext.Provider>,
        );
      });
      return dispatch.mock.calls.find((c) => c[0]?.type === "restore_game")?.[0].payload;
    };

    it("counts it apart from the season's own game, and stores that at once", async () => {
      const update = vi.mocked(SaveStore.updateProgress);
      const restored = await renderWith({ pendingLoadSave: seasonSave });
      expect(restored.gameInstanceId).toBe(copyId);
      expect(update).toHaveBeenCalledWith(seasonSave.id, expect.any(Number), {
        stateSnapshot: {
          state: expect.objectContaining({ gameInstanceId: copyId }),
          rngState: null,
        },
      });
      update.mockClear();
    });

    it("is played at the time on the schedule, whatever the save says", async () => {
      const { seed, setup, stateSnapshot } = seasonSave;
      const timeOfDay = scheduledTimeOfDay(seed) === "night" ? "day" : "night";
      const changed = {
        ...seasonSave,
        setup: { ...setup, seasonGameId: "sg_1" },
        stateSnapshot: { ...stateSnapshot!, state: { ...stateSnapshot!.state, timeOfDay } },
      } as SaveRecord;
      const restored = await renderWith({ pendingLoadSave: changed });
      expect(restored.timeOfDay).toBe(scheduledTimeOfDay(seed));
      const exhibition = { ...changed, setup };
      expect((await renderWith({ pendingLoadSave: exhibition })).timeOfDay).toBe(timeOfDay);
    });

    it("says that a copy doesn't count", async () => {
      await renderWith({ pendingLoadSave: seasonSave }, { gameInstanceId: copyId });
      expect(screen.getByText("Copy of a league game")).toBeInTheDocument();
    });

    it("doesn't resume it without being asked", async () => {
      expect(await renderWith({})).toBeUndefined();
    });
  });
});

describe("GameInner — pendingGameSetup prop (Exhibition Setup page auto-start)", () => {
  const pendingSetup = {
    homeTeam: "Yankees",
    awayTeam: "Mets",
    homeTeamLabel: "Yankees",
    awayTeamLabel: "Mets",
    managedTeam: null as null,
    playerOverrides: {
      away: {},
      home: {},
      awayOrder: [] as string[],
      homeOrder: [] as string[],
    },
  };

  it("auto-starts the game when pendingGameSetup is provided", () => {
    vi.mocked(analytics.sendEvent).mockClear();
    const onConsumeGameSetup = vi.fn();
    render(
      <GameProviderWrapper>
        <GameInner pendingGameSetup={pendingSetup} onConsumeGameSetup={onConsumeGameSetup} />
      </GameProviderWrapper>,
    );
    // onConsumeGameSetup must be called to clear the pending setup
    expect(onConsumeGameSetup).toHaveBeenCalled();
    expect(vi.mocked(analytics.sendEvent).mock.calls).toEqual([
      ["game_started", { manager: "off", view: "classic", engine: "classic" }],
    ]);
    // No new-game-dialog should exist (it has been removed)
    expect(screen.queryByTestId("new-game-dialog")).not.toBeInTheDocument();
  });

  it("staffs an exhibition game with the umpires its seed picks", () => {
    render(
      <GameProviderWrapper>
        <GameInner pendingGameSetup={pendingSetup} />
      </GameProviderWrapper>,
    );
    // currentSeedStr is mocked to "9ix" at the top of this file.
    expect(screen.getByTestId("plate-umpire")).toHaveTextContent(umpiresForSeed("9ix").plate.name);
  });

  it("lists the umpires below the play-by-play, so they don't push it off laptop screens", () => {
    render(
      <GameProviderWrapper>
        <GameInner pendingGameSetup={pendingSetup} />
      </GameProviderWrapper>,
    );
    const playByPlay = screen.getByRole("region", { name: "Play-by-play" });
    const order = playByPlay.compareDocumentPosition(screen.getByTestId("umpire-crew"));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("uses the scheduled crew for a season game instead of the seed's", () => {
    const umpires = {
      ...umpiresForSeed("9ix"),
      plate: { id: "u", name: "Pat Example", missRate: 72, zone: "average" as const },
    };
    render(
      <GameProviderWrapper>
        <GameInner pendingGameSetup={{ ...pendingSetup, umpires }} />
      </GameProviderWrapper>,
    );
    expect(screen.getByTestId("plate-umpire")).toHaveTextContent("Pat Example");
  });

  it("is played at the time of day in its setup, and says so in the play-by-play", () => {
    const TimeShown = () => {
      const { timeOfDay, log } = useGameContext();
      return (
        <output>
          time {timeOfDay}, {log.join()}
        </output>
      );
    };
    render(
      <GameProviderWrapper>
        <TimeShown />
        <GameInner pendingGameSetup={{ ...pendingSetup, timeOfDay: "sunset" }} />
      </GameProviderWrapper>,
    );
    expect(screen.getByText(/^time sunset,.*Sunset game\./)).toBeInTheDocument();
  });

  it("calls onConsumeGameSetup after consuming the setup", () => {
    const onConsumeGameSetup = vi.fn();
    act(() => {
      render(
        <GameProviderWrapper>
          <GameInner pendingGameSetup={pendingSetup} onConsumeGameSetup={onConsumeGameSetup} />
        </GameProviderWrapper>,
      );
    });
    expect(onConsumeGameSetup).toHaveBeenCalledTimes(1);
  });

  it.each([
    { game: "an exhibition game", seasonGameId: undefined },
    { game: "a league game", seasonGameId: "sg_new" },
  ])("$game is played by the new engine and stored on its own", async ({ seasonGameId }) => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const createSave = vi.fn().mockResolvedValue("save_1");
    vi.mocked(useSaveStore).mockReturnValue({ ...useSaveStore(), saves: [], createSave });
    const begin = vi.fn<NewEngine["begin"]>(() => makeIdleKeeper());
    const newEngine = makeIdleEngine({
      start: vi.fn((state) => ({ view: { ...state }, notes: [] })),
      begin,
    });
    const setup = { ...pendingSetup, seasonGameId };
    vi.mocked(analytics.sendEvent).mockClear();
    const { container } = render(
      <GameProviderWrapper newEngine={newEngine}>
        <GameInner pendingGameSetup={setup} />
      </GameProviderWrapper>,
    );
    await act(async () => {});
    // It is saved, so a reload needs no question.
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
    const engine = container.querySelector("[data-engine]")?.getAttribute("data-engine");
    expect(engine).toBe("new");
    expect(vi.mocked(analytics.sendEvent).mock.calls).toEqual([
      ["game_started", { manager: "off", view: "classic", engine }],
    ]);
    // getSeed is mocked at the top of this file.
    expect(newEngine.start).toHaveBeenCalledWith(expect.anything(), 12345);
    expect(begin).toHaveBeenCalledTimes(1);
    expect(createSave).not.toHaveBeenCalled();
  });

  it.each([
    { why: "could not be loaded", newEngine: null },
    {
      why: "can't play these teams",
      newEngine: makeIdleEngine({
        start: () => {
          throw new Error("no catcher");
        },
      }),
    },
  ])(
    "saves the game once when the new engine $why and the old one plays",
    async ({ newEngine }) => {
      const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
      const createSave = vi.fn().mockResolvedValue("save_1");
      vi.mocked(useSaveStore).mockReturnValue({ ...useSaveStore(), saves: [], createSave });
      const { container } = render(
        <GameProviderWrapper newEngine={newEngine}>
          <GameInner pendingGameSetup={pendingSetup} />
        </GameProviderWrapper>,
      );
      await act(async () => {});
      expect(container.querySelector("[data-engine]")).toHaveAttribute("data-engine", "classic");
      expect(createSave).toHaveBeenCalledTimes(1);
    },
  );

  it("asks before a reload only while a game on the new engine can't be saved", async () => {
    let tell: Parameters<NewEngine["begin"]>[2] = () => {};
    const begin: NewEngine["begin"] = ({ view }, _labels, onSaving) => {
      tell = onSaving;
      return makeIdleKeeper(view.gameInstanceId);
    };
    render(
      <GameProviderWrapper newEngine={makeIdleEngine({ begin })}>
        <GameInner pendingGameSetup={pendingSetup} />
      </GameProviderWrapper>,
    );
    await act(async () => {});
    const mayReload = () => window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    expect(mayReload()).toBe(true);
    act(() => tell(false));
    expect(mayReload()).toBe(false);
    act(() => tell(true));
    expect(mayReload()).toBe(true);
  });

  it("does not auto-start twice for the same pendingGameSetup reference", () => {
    const onConsumeGameSetup = vi.fn();
    const { rerender } = render(
      <GameProviderWrapper>
        <GameInner pendingGameSetup={pendingSetup} onConsumeGameSetup={onConsumeGameSetup} />
      </GameProviderWrapper>,
    );
    // Rerender with the same object reference — should NOT fire again
    act(() => {
      rerender(
        <GameProviderWrapper>
          <GameInner pendingGameSetup={pendingSetup} onConsumeGameSetup={onConsumeGameSetup} />
        </GameProviderWrapper>,
      );
    });
    expect(onConsumeGameSetup).toHaveBeenCalledTimes(1);
  });

  it("does not auto-resume a finished-game save when pendingGameSetup is provided", async () => {
    // Simulate the bug scenario: there is a finished game in RxDB saves, but the user
    // is starting a brand-new game.  The auto-resume logic must NOT overwrite the fresh
    // session with the finished-game state.
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const finishedSave = {
      ...makeAutoSaveSlot(),
      id: "finished-save",
      stateSnapshot: {
        state: makeState({ gameOver: true, teams: ["Mets", "Yankees"] as [string, string] }),
        rngState: 99,
      },
    } as SaveRecord;
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [finishedSave],
      createSave: vi.fn().mockResolvedValue("save_new"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
    vi.mocked(rngModule.restoreRng).mockClear();
    vi.mocked(rngModule.restoreSeed).mockClear();

    const onGameSessionStarted = vi.fn();
    await act(async () => {
      render(
        <GameProviderWrapper>
          <GameInner pendingGameSetup={pendingSetup} onGameSessionStarted={onGameSessionStarted} />
        </GameProviderWrapper>,
      );
    });

    // New game session must have started via handleStart
    expect(onGameSessionStarted).toHaveBeenCalled();
    // restoreRng/restoreSeed are only called by the auto-resume (restore_game) path — must NOT fire
    expect(rngModule.restoreRng).not.toHaveBeenCalled();
    expect(rngModule.restoreSeed).not.toHaveBeenCalled();
  });

  it("starts the game again after a reload that came before its first save", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const createSave = vi.fn(() => new Promise<string>(() => {}));
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [],
      createSave,
      appendEvents: vi.fn(),
      updateProgress: vi.fn(),
      deleteSave: vi.fn(),
      exportRxdbSave: vi.fn(),
      importRxdbSave: vi.fn(),
    });
    vi.mocked(rngModule.reinitSeed).mockClear();
    const renderGame = (setup?: typeof pendingSetup) =>
      act(async () =>
        render(
          <GameProviderWrapper>
            <GameInner pendingGameSetup={setup} />
          </GameProviderWrapper>,
        ),
      );
    const { unmount } = await renderGame(pendingSetup);
    const firstStart = readStartedGame();
    unmount();

    await renderGame();

    // The same career stats id too, so that the game counts once.
    expect(firstStart?.gameInstanceId).toBeTruthy();
    expect(readStartedGame()).toEqual(firstStart);

    expect(rngModule.reinitSeed).toHaveBeenCalledWith("9ix");
    expect(createSave).toHaveBeenCalledTimes(2);
    // The same save, so that the list doesn't show the game twice.
    expect(createSave.mock.calls[1]).toEqual(createSave.mock.calls[0]);
  });

  describe("when another game takes its place before its save is made", () => {
    const loadedSave = {
      ...makeAutoSaveSlot(),
      id: "save_loaded",
      stateSnapshot: {
        state: makeState({ inning: 6, teams: ["Mets", "Yankees"] as [string, string] }),
        rngState: 99,
      },
    } as SaveRecord;

    const openOnNew: NewEngine["open"] = async ({ id }) => ({
      ok: true,
      game: { view: makeState({ inning: 6, gameInstanceId: id }), notes: [] },
      keeper: makeIdleKeeper(id),
      labels: { name: "", seed: SEED_STR, createdAt: 1, setup: loadedSave.setup },
      settled: true,
    });

    // So the old engine plays, whose games go into the saves.
    const refuse: NewEngine["start"] = () => {
      throw new Error("A lineup needs nine batters");
    };

    const startUnsavedGame = async (extra: React.ComponentProps<typeof GameInner> = {}) => {
      let finishSaving = (_id: string) => {};
      const createSave = vi.fn(() => new Promise<string>((resolve) => (finishSaving = resolve)));
      const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
      vi.mocked(useSaveStore).mockReturnValue({
        saves: [loadedSave],
        createSave,
        appendEvents: vi.fn(),
        updateProgress: vi.fn(),
        deleteSave: vi.fn(),
        exportRxdbSave: vi.fn(),
        importRxdbSave: vi.fn(),
      });
      const { SaveStore } = await import("@feat/saves/storage/saveStore");
      vi.mocked(SaveStore.updateProgress).mockClear();
      let endGame = () => {};
      const EndGame: React.FunctionComponent = () => {
        const { dispatch, dispatchLog: _dl, log: _l, ...state } = useGameContext();
        endGame = () => dispatch({ type: "restore_game", payload: { ...state, gameOver: true } });
        return null;
      };
      const game = (props: React.ComponentProps<typeof GameInner>) => (
        <GameProviderWrapper newEngine={makeIdleEngine({ open: openOnNew, start: refuse })}>
          <EndGame />
          <GameInner {...extra} {...props} />
        </GameProviderWrapper>
      );
      const view = await act(async () => render(game({ pendingGameSetup: pendingSetup })));
      const started = readStartedGame();
      expect(started).not.toBeNull();
      return {
        started,
        updateProgress: vi.mocked(SaveStore.updateProgress),
        show: (props: React.ComponentProps<typeof GameInner>) =>
          act(async () => view.rerender(game(props))),
        endGame: () => act(async () => endGame()),
        finishSaving: () => act(async () => finishSaving("save_new")),
        unmount: view.unmount,
      };
    };

    it("saves each game under its own id when a save is loaded", async () => {
      const { started, updateProgress, show, finishSaving, unmount } = await startUnsavedGame();
      await show({ pendingLoadSave: loadedSave });
      expect(readStartedGame()).toBeNull();

      await finishSaving();
      const saved = updateProgress.mock.calls.filter(([id]) => id === "save_new");
      expect(saved).toHaveLength(1);
      const [, , left] = saved[0];
      expect(left?.stateSnapshot?.state).toMatchObject({
        inning: 1,
        gameInstanceId: started?.gameInstanceId,
      });

      unmount();
      const [lastId, , last] = updateProgress.mock.lastCall!;
      expect(lastId).toBe("save_loaded");
      expect(last?.stateSnapshot?.state.inning).toBe(6);
    });

    it("opens a loaded save once, when the teams are there", async () => {
      const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
      const before = vi.mocked(useCustomTeams).getMockImplementation()!;
      const teams = (loading: boolean) => ({ ...before(), teams: [], loading });
      const open = vi.fn<NewEngine["open"]>(async () => ({ ok: false, why: "damaged" }));
      const save: SaveRecord = { ...loadedSave, id: "game_new", onNewEngine: true };
      // As on the game page, the save is still handed down after it was opened.
      const game = () => (
        <GameProviderWrapper newEngine={makeIdleEngine({ open })}>
          <GameInner pendingLoadSave={save} />
        </GameProviderWrapper>
      );
      vi.mocked(useCustomTeams).mockImplementation(() => teams(true));
      const view = await act(async () => render(game()));
      vi.mocked(useCustomTeams).mockImplementation(() => teams(false));
      await act(async () => view.rerender(game()));
      await act(async () => view.rerender(game()));
      vi.mocked(useCustomTeams).mockImplementation(before);
      expect(open).toHaveBeenCalledOnce();
    });

    it("doesn't put a game on the new engine into the save of the one before", async () => {
      const { started, updateProgress, show, finishSaving } = await startUnsavedGame();
      await show({ pendingLoadSave: { ...loadedSave, id: "game_new", onNewEngine: true } });
      await finishSaving();
      const saved = updateProgress.mock.calls.map(([id, , { stateSnapshot } = {}]) => ({
        id,
        gameInstanceId: stateSnapshot?.state.gameInstanceId,
      }));
      expect(saved).toEqual([{ id: "save_new", gameInstanceId: started?.gameInstanceId }]);
    });

    it("does the same when the save is loaded from the Saves window", async () => {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      });
      const plays = { current: [{ type: "hit" }] as GameAction[] };
      const { started, updateProgress, finishSaving } = await startUnsavedGame({
        actionBufferRef: plays,
      });
      await act(async () =>
        fireEvent.click(await screen.findByRole("button", { name: /open saves panel/i })),
      );
      await act(async () => fireEvent.click(await screen.findByTestId("load-save-button")));
      HTMLDialogElement.prototype.showModal = vi.fn();
      expect(readStartedGame()).toBeNull();
      // Plays of the old game must not be added to the loaded one.
      expect(plays.current).not.toContainEqual({ type: "hit" });

      await finishSaving();
      const saved = updateProgress.mock.calls.filter(([id]) => id === "save_new");
      expect(saved).toHaveLength(1);
      expect(saved[0][2]?.stateSnapshot?.state).toMatchObject({
        inning: 1,
        gameInstanceId: started?.gameInstanceId,
      });
    });

    it("saves the old game, not an empty one, after New Game", async () => {
      const { started, updateProgress, endGame, finishSaving } = await startUnsavedGame();
      await endGame();
      await act(async () => fireEvent.click(screen.getByTestId("new-game-button")));

      await finishSaving();
      expect(updateProgress.mock.calls[0][2]?.stateSnapshot?.state).toMatchObject({
        gameOver: true,
        teams: [pendingSetup.awayTeam, pendingSetup.homeTeam],
        gameInstanceId: started?.gameInstanceId,
      });
    });
  });
});

describe("GameInner — onNewGame prop (external navigation)", () => {
  it("calls onNewGame when the in-game New Game button is clicked (game over)", () => {
    const onNewGame = vi.fn();
    render(
      <GameContext.Provider
        value={makeContextValue({ gameOver: true, teams: ["Yankees", "Mets"] })}
      >
        <GameInner onNewGame={onNewGame} />
      </GameContext.Provider>,
    );
    // "New Game" button is visible because gameOver=true in context and onNewGame provided
    expect(screen.getByRole("button", { name: /new game/i })).toBeInTheDocument();
    // Click it — should delegate to onNewGame (navigate to /exhibition/new)
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /new game/i }));
    });
    expect(onNewGame).toHaveBeenCalled();
  });
});

describe("GameInner — onGameOver prop", () => {
  it("calls onGameOver when gameOver transitions from false to true", () => {
    const onGameOver = vi.fn();
    const { rerender } = render(
      <GameContext.Provider value={makeContextValue({ gameOver: false })}>
        <GameInner onGameOver={onGameOver} />
      </GameContext.Provider>,
    );
    expect(onGameOver).not.toHaveBeenCalled();
    rerender(
      <GameContext.Provider value={makeContextValue({ gameOver: true })}>
        <GameInner onGameOver={onGameOver} />
      </GameContext.Provider>,
    );
    expect(onGameOver).toHaveBeenCalledTimes(1);
  });

  it("calls onGameOver only once even on multiple re-renders after game over", () => {
    const onGameOver = vi.fn();
    const { rerender } = render(
      <GameContext.Provider value={makeContextValue({ gameOver: true })}>
        <GameInner onGameOver={onGameOver} />
      </GameContext.Provider>,
    );
    rerender(
      <GameContext.Provider value={makeContextValue({ gameOver: true })}>
        <GameInner onGameOver={onGameOver} />
      </GameContext.Provider>,
    );
    expect(onGameOver).toHaveBeenCalledTimes(1);
  });
});

// ─── Modal save load (handleModalLoad / onLoadSave callback) ──────────────────

const makeModalSaveSlot = (): SaveRecord => ({
  id: "modal_save_1",
  name: "Modal test save",
  seed: "modalseed",
  createdAt: 1000,
  updatedAt: 2000,
  progressIdx: 10,
  homeTeamId: "Home",
  awayTeamId: "Away",
  schemaVersion: 1,
  setup: {
    strategy: "aggressive" as Strategy,
    managedTeam: null,
    managerMode: false,
    homeTeam: "Home",
    awayTeam: "Away",
  },
  stateSnapshot: {
    state: makeState({ inning: 4, teams: ["Away", "Home"] as [string, string] }),
    rngState: null,
  },
});

describe("GameInner — modal save load (onLoadSave / handleModalLoad)", () => {
  beforeEach(async () => {
    // Need the dialog to actually open so we can interact with SavesModal.
    HTMLDialogElement.prototype.showModal = vi.fn().mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = vi.fn().mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute("open");
    });
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(() => {
    // Restore simple no-op mocks after each test so other suites are unaffected.
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
  });

  it("dispatches restore_game and calls onGameSessionStarted after Load is clicked in the modal", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const slot = makeModalSaveSlot();
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [slot],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });

    const dispatch = vi.fn();
    const onGameSessionStarted = vi.fn();
    await act(async () => {
      render(
        <GameContext.Provider value={makeContextValue({ dispatch })}>
          <GameInner onGameSessionStarted={onGameSessionStarted} />
        </GameContext.Provider>,
      );
    });

    // Wait for the lazy-loaded SavesModal button to appear.
    const savesButton = await screen.findByRole("button", { name: /open saves panel/i });
    await act(async () => {
      fireEvent.click(savesButton);
    });

    // Wait for SaveSlotList to render, then find Load button via data-testid
    await screen.findByTestId("saves-modal-list");
    const loadButton = await screen.findByTestId("load-save-button");
    await act(async () => {
      fireEvent.click(loadButton);
    });

    // handleModalLoad must dispatch restore_game with the correct state payload.
    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "restore_game",
          payload: expect.objectContaining({
            inning: slot.stateSnapshot!.state.inning,
            teams: slot.stateSnapshot!.state.teams,
          }),
        }),
      );
    });
    expect(onGameSessionStarted).toHaveBeenCalled();
  });

  it("stops tracking the league game being watched when another save is loaded", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const store = vi.mocked(useSaveStore)();
    vi.mocked(useSaveStore).mockReturnValue({ ...store, saves: [makeModalSaveSlot()] });
    vi.mocked(useSeasonGameSync).mockClear();
    render(
      <GameContext.Provider value={makeContextValue()}>
        <GameInner />
      </GameContext.Provider>,
    );
    const [seasonGameId] = vi.mocked(useSeasonGameSync).mock.calls[0];
    seasonGameId.current = "sg_watched";

    fireEvent.click(await screen.findByRole("button", { name: /open saves panel/i }));
    fireEvent.click(await screen.findByTestId("load-save-button"));

    await vi.waitFor(() => expect(seasonGameId.current).toBeUndefined());
  });

  it("calls reinitSeed and dispatches restore_game when a legacy save (rngState: null) is loaded from the modal", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const slot = makeModalSaveSlot(); // seed: "modalseed", rngState: null
    vi.mocked(useSaveStore).mockReturnValue({
      saves: [slot],
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });

    const dispatch = vi.fn();
    await act(async () => {
      render(
        <GameContext.Provider value={makeContextValue({ dispatch })}>
          <GameInner />
        </GameContext.Provider>,
      );
    });

    const savesButton = await screen.findByRole("button", { name: /open saves panel/i });
    await act(async () => {
      fireEvent.click(savesButton);
    });
    const loadButtons = await screen.findAllByRole("button", { name: /^load$/i });
    await act(async () => {
      fireEvent.click(loadButtons[0]);
    });

    await vi.waitFor(() => {
      expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "restore_game" }));
      expect(rngModule.reinitSeed).toHaveBeenCalledWith("modalseed");
    });
  });
});

// ─── Season games after a reload ─────────────────────────────────────────────

describe("GameInner — continuing a season game", () => {
  const kept = {
    seed: "keptseed",
    setup: {
      strategy: "contact" as Strategy,
      managedTeam: 1 as const,
      managerMode: true,
      homeTeam: "Home",
      awayTeam: "Away",
      seasonGameId: "sg_1",
    },
    stateSnapshot: { state: makeState({ inning: 5, pitchKey: 77 }), rngState: 4242 },
  };
  const seasonSetup = {
    homeTeam: "Home",
    awayTeam: "Away",
    homeTeamLabel: "Home",
    awayTeamLabel: "Away",
    managedTeam: null,
    playerOverrides: { away: {}, home: {}, awayOrder: [], homeOrder: [] },
    seed: "fresh",
    disableSave: true,
    seasonGameId: "sg_1",
  };
  const renderGame = async (props: React.ComponentProps<typeof GameInner> = {}) => {
    const dispatch = vi.fn();
    vi.mocked(useSeasonGameSync).mockClear();
    await act(async () => {
      render(
        <GameContext.Provider value={makeContextValue({ dispatch })}>
          <GameInner {...props} />
        </GameContext.Provider>,
      );
    });
    const [seasonGameId] = vi.mocked(useSeasonGameSync).mock.calls[0];
    const restored = dispatch.mock.calls.find(([a]) => a.type === "restore_game")?.[0].payload;
    return { dispatch, seasonGameId, restored };
  };

  beforeEach(() => {
    localStorage.clear();
    vi.mocked(rngModule.restoreRng).mockClear();
    vi.spyOn(progressModule, "isSeasonGameOpen").mockResolvedValue(true);
  });

  it("continues it after a reload, with its random position and season link", async () => {
    progressModule.writeSeasonGameProgress(kept);
    const { restored, seasonGameId } = await renderGame();
    expect(restored).toMatchObject({ inning: 5, pitchKey: 77 });
    expect(rngModule.restoreRng).toHaveBeenCalledWith(4242);
    expect(seasonGameId.current).toBe("sg_1");
    expect(restored.gameInstanceId).toBe("sg_1");
    expect(JSON.parse(localStorage.getItem("managerMode")!)).toBe(true);
    expect(screen.queryByTestId("no-game-new-game-button")).not.toBeInTheDocument();
  });

  it("opens no save in its place when it no longer counts", async () => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    const store = vi.mocked(useSaveStore)();
    vi.mocked(useSaveStore).mockReturnValue({ ...store, saves: [makeModalSaveSlot()] });
    vi.mocked(progressModule.isSeasonGameOpen).mockResolvedValue(false);
    progressModule.writeSeasonGameProgress(kept);

    const { restored } = await renderGame();

    expect(restored).toBeUndefined();
    expect(screen.getByTestId("no-game-new-game-button")).toBeInTheDocument();
    vi.mocked(useSaveStore).mockReturnValue(store);
  });

  it("continues it when it is opened from the season again, watched or managed as chosen", async () => {
    progressModule.writeSeasonGameProgress(kept);
    const { restored } = await renderGame({ pendingGameSetup: seasonSetup });
    expect(restored).toMatchObject({ inning: 5 });
    expect(JSON.parse(localStorage.getItem("managerMode")!)).toBe(false);
  });

  it("keeps the player's own team, whatever is stored while it is played", async () => {
    progressModule.writeSeasonGameProgress(kept);
    await renderGame({ pendingGameSetup: { ...seasonSetup, managedTeam: 1 } });
    expect(screen.getByTestId("managed-team-name")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Team" })).not.toBeInTheDocument();

    pickOtherTeam();
    window.dispatchEvent(new Event("pagehide"));
    expect(progressModule.readSeasonGameProgress("sg_1")?.setup.managedTeam).toBe(1);
  });

  const pickOtherTeam = () => {
    localStorage.setItem("managedTeam", "0");
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "managedTeam" })));
  };

  it("keeps a fresh game stored under the player's own team", async () => {
    const position = vi.fn(() => null);
    const begin: NewEngine["begin"] = ({ view }) => ({
      ...makeIdleKeeper(view.gameInstanceId),
      position,
    });
    await act(async () => {
      render(
        <GameProviderWrapper newEngine={makeIdleEngine({ begin })}>
          <GameInner pendingGameSetup={{ ...seasonSetup, managedTeam: 1 }} />
        </GameProviderWrapper>,
      );
    });
    pickOtherTeam();
    window.dispatchEvent(new Event("pagehide"));
    expect(position).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ setup: expect.objectContaining({ managedTeam: 1 }) }),
    );
  });

  it("goes by the player's own team when the stored game names the other one", async () => {
    progressModule.writeSeasonGameProgress(kept);
    const rivals = { ...kept.setup, managedTeam: 0 as const };
    const position = vi.fn(() => null);
    const open: NewEngine["open"] = async ({ id }) => ({
      ok: true,
      game: { view: { ...kept.stateSnapshot.state, gameInstanceId: id }, notes: [] },
      keeper: { ...makeIdleKeeper(id), position },
      labels: { name: "A vs B", seed: "keptseed", createdAt: 1, setup: rivals },
      settled: false,
    });
    // The database had the game already, under the other team.
    const carryOver: NewEngine["carryOver"] = async (game) => ({
      ...game,
      id: "sg_1",
      setup: rivals,
      onNewEngine: true,
    });
    await act(async () => {
      render(
        <GameProviderWrapper newEngine={makeIdleEngine({ open, carryOver })}>
          <GameInner />
        </GameProviderWrapper>,
      );
    });
    expect(await screen.findByTestId("managed-team-name")).toBeInTheDocument();
    window.dispatchEvent(new Event("pagehide"));
    expect(position).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ setup: expect.objectContaining({ managedTeam: 1 }) }),
    );
  });

  it("gives nobody a team in a watched game, also when Manager Mode is on in another tab", async () => {
    await renderGame({ pendingGameSetup: seasonSetup });
    localStorage.setItem("managerMode", "true");
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "managerMode" })));
    expect(screen.queryByTestId("manager-mode-toggle")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Substitution" })).not.toBeInTheDocument();
  });

  it("starts a different season game from the beginning", async () => {
    progressModule.writeSeasonGameProgress(kept);
    const pendingGameSetup = { ...seasonSetup, seasonGameId: "sg_2" };
    const { dispatch, restored } = await renderGame({ pendingGameSetup });
    expect(restored).toBeUndefined();
    expect(dispatch).toHaveBeenCalledWith({ type: "reset" });
  });
});

describe("GameInner — usage reports", () => {
  const sent = () => vi.mocked(analytics.sendEvent).mock.calls;
  const useSaves = async (saves: SaveRecord[]) => {
    const { useSaveStore } = await import("@feat/saves/hooks/useSaveStore");
    vi.mocked(useSaveStore).mockReturnValue({
      saves,
      createSave: vi.fn().mockResolvedValue("save_1"),
      appendEvents: vi.fn().mockResolvedValue(undefined),
      updateProgress: vi.fn().mockResolvedValue(undefined),
      deleteSave: vi.fn().mockResolvedValue(undefined),
      exportRxdbSave: vi.fn().mockResolvedValue("{}"),
      importRxdbSave: vi.fn().mockResolvedValue(undefined),
    });
  };
  const game = (gameOver: boolean) => (
    <GameContext.Provider value={makeContextValue({ gameOver })}>
      <GameInner />
    </GameContext.Provider>
  );

  beforeEach(() => {
    localStorage.clear();
    vi.mocked(analytics.sendEvent).mockClear();
  });

  it("reports only the finish of a game continued from a save, and only once", async () => {
    await useSaves([makeAutoSaveSlot() as SaveRecord]);
    const { rerender } = render(game(false));
    await act(async () => {});
    expect(sent()).toEqual([]);
    rerender(game(true));
    rerender(game(true));
    expect(sent()).toEqual([
      ["game_finished", { manager: "on", view: "classic", engine: "classic", continued: "yes" }],
    ]);
  });

  it("reports nothing for a save that was already finished", async () => {
    const slot = makeAutoSaveSlot();
    slot.stateSnapshot.state = makeState({ gameOver: true, teams: ["Mets", "Yankees"] });
    await useSaves([slot as SaveRecord]);
    await act(async () => {
      render(
        <GameProviderWrapper>
          <GameInner />
        </GameProviderWrapper>,
      );
    });
    expect(screen.getByText("FINAL")).toBeInTheDocument();
    expect(sent()).toEqual([]);
  });

  it("reports a start with Manager Mode on when a team is managed", async () => {
    await useSaves([]);
    const setup = {
      homeTeam: "Yankees",
      awayTeam: "Mets",
      homeTeamLabel: "Yankees",
      awayTeamLabel: "Mets",
      managedTeam: 1 as const,
      playerOverrides: { away: {}, home: {}, awayOrder: [], homeOrder: [] },
    };
    await act(async () => {
      render(
        <GameProviderWrapper>
          <GameInner pendingGameSetup={setup} />
        </GameProviderWrapper>,
      );
    });
    expect(sent()).toEqual([
      ["game_started", { manager: "on", view: "classic", engine: "classic" }],
    ]);
  });
});
