import * as React from "react";

import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { assembleRoster } from "@feat/customTeams/storage/customTeamPlayerDocs";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { oldDemoTeams } from "@test/helpers/demoTeams";

// Mock the CustomTeamStore and logger before importing the hook so they are
// intercepted before any module-level code runs.
vi.mock("@feat/customTeams/storage/customTeamStore", () => ({
  CustomTeamStore: {
    listCustomTeams: vi.fn(),
    getCustomTeam: vi.fn(),
    createCustomTeam: vi.fn(),
    updateCustomTeam: vi.fn(),
  },
}));

vi.mock("@shared/utils/logger", () => ({
  appLog: {
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";

const mockStore = CustomTeamStore as unknown as {
  listCustomTeams: ReturnType<typeof vi.fn>;
  getCustomTeam: ReturnType<typeof vi.fn>;
  createCustomTeam: ReturnType<typeof vi.fn>;
  updateCustomTeam: ReturnType<typeof vi.fn>;
};

const mockLog = appLog as unknown as {
  warn: ReturnType<typeof vi.fn>;
};

let useSeedDemoTeamsFn: () => void;
let onDemoTeamsSeeded: (listener: () => void) => () => void;
let demoSeedDoneKey = "ballgame:demoSeedDone";

beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();
  const mod = await import("./useSeedDemoTeams");
  useSeedDemoTeamsFn = mod.useSeedDemoTeams;
  onDemoTeamsSeeded = mod.onDemoTeamsSeeded;
  demoSeedDoneKey = mod.DEMO_SEED_DONE_KEY;
  localStorage.clear();
  mockStore.getCustomTeam.mockResolvedValue(null);
  mockStore.createCustomTeam.mockResolvedValue("ct_some_id");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useSeedDemoTeams", () => {
  it("does nothing when custom teams already exist", async () => {
    mockStore.listCustomTeams.mockResolvedValue([{ id: "ct_existing", name: "Some Team" }]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() => expect(mockStore.listCustomTeams).toHaveBeenCalledOnce());
    expect(mockStore.createCustomTeam).not.toHaveBeenCalled();
  });

  it("does nothing when only archived teams exist (includeArchived: true)", async () => {
    mockStore.listCustomTeams.mockResolvedValue([
      { id: "ct_archived", name: "Old Team", metadata: { archived: true } },
    ]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() => expect(mockStore.listCustomTeams).toHaveBeenCalledOnce());
    expect(mockStore.createCustomTeam).not.toHaveBeenCalled();
    // Must pass includeArchived: true so archived-only installs are not treated as empty
    expect(mockStore.listCustomTeams).toHaveBeenCalledWith({
      withRoster: false,
      includeArchived: true,
    });
  });

  it("creates all demo teams when the collection is empty", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );
  });

  it("sets the localStorage done-flag after seeding", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );
    expect(localStorage.getItem(demoSeedDoneKey)).toBe("1");
  });

  it("skips seeding when the localStorage done-flag is already set (E2E suppression)", async () => {
    localStorage.setItem(demoSeedDoneKey, "1");

    renderHook(() => useSeedDemoTeamsFn());

    // Use waitFor (which wraps in act) so React effects are fully flushed before
    // asserting. Avoids the flakiness of a fixed-duration setTimeout.
    await waitFor(() => {
      expect(mockStore.listCustomTeams).not.toHaveBeenCalled();
      expect(mockStore.createCustomTeam).not.toHaveBeenCalled();
    });
  });

  it("continues to seed when localStorage.getItem throws (unavailable storage)", async () => {
    // Simulate a browser where localStorage is blocked/unavailable.
    const getItemSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());

    // Should still fall through to the DB check and seed the teams.
    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );

    getItemSpy.mockRestore();
  });

  it("passes correct team info and deterministic ID to createCustomTeam", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );

    DEMO_TEAMS.forEach((def, i) => {
      const [input, meta] = mockStore.createCustomTeam.mock.calls[i] as [
        { name: string; city: string; abbreviation: string },
        { id: string },
      ];
      expect(input.name).toBe(def.name);
      expect(input.city).toBe(def.city);
      expect(input.abbreviation).toBe(def.abbreviation);
      expect(meta.id).toBe(def.demoId);
    });
  });

  it("forwards position, handedness, and pitchingRole to every roster player", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );

    DEMO_TEAMS.forEach((def, i) => {
      const [input] = mockStore.createCustomTeam.mock.calls[i] as [
        {
          roster: {
            lineup: Array<{ position?: string; handedness?: string; pitchingRole?: string }>;
            bench: Array<{ position?: string; handedness?: string }>;
            pitchers: Array<{ position?: string; handedness?: string; pitchingRole?: string }>;
          };
        },
        unknown,
      ];

      // Every lineup player must have a position and handedness.
      input.roster.lineup.forEach((p, j) => {
        expect(p.position, `${def.name} lineup[${j}].position`).toBeDefined();
        expect(p.position, `${def.name} lineup[${j}].position non-empty`).not.toBe("");
        expect(p.handedness, `${def.name} lineup[${j}].handedness`).toBeDefined();
        expect(p.handedness, `${def.name} lineup[${j}].handedness non-empty`).not.toBe("");
      });

      // Every bench player must have a position and handedness.
      input.roster.bench.forEach((p, j) => {
        expect(p.position, `${def.name} bench[${j}].position`).toBeDefined();
        expect(p.position, `${def.name} bench[${j}].position non-empty`).not.toBe("");
        expect(p.handedness, `${def.name} bench[${j}].handedness`).toBeDefined();
        expect(p.handedness, `${def.name} bench[${j}].handedness non-empty`).not.toBe("");
      });

      // Every pitcher must have a position, handedness, and pitchingRole.
      input.roster.pitchers.forEach((p, j) => {
        expect(p.position, `${def.name} pitcher[${j}].position`).toBeDefined();
        expect(p.position, `${def.name} pitcher[${j}].position non-empty`).not.toBe("");
        expect(p.handedness, `${def.name} pitcher[${j}].handedness`).toBeDefined();
        expect(p.handedness, `${def.name} pitcher[${j}].handedness non-empty`).not.toBe("");
        expect(p.pitchingRole, `${def.name} pitcher[${j}].pitchingRole`).toBeDefined();
        expect(p.pitchingRole, `${def.name} pitcher[${j}].pitchingRole non-empty`).not.toBe("");
      });
    });
  });

  it("does not re-seed when the hook mounts a second time in the same page load", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());
    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );

    // Second mount — must reuse the in-flight promise and not trigger more calls.
    renderHook(() => useSeedDemoTeamsFn());
    await new Promise((r) => setTimeout(r, 0));
    expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length);
  });

  it("treats a per-team error as a graceful skip and continues seeding", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);
    // First team fails (e.g. duplicate from another tab); second succeeds.
    mockStore.createCustomTeam
      .mockRejectedValueOnce(new Error(`A team named "${DEMO_TEAMS[0].name}" already exists`))
      .mockResolvedValue("ct_some_id");

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );
    expect(mockLog.warn).toHaveBeenCalled();
    // One team is missing, so the next launch has to look again.
    expect(localStorage.getItem(demoSeedDoneKey)).not.toBe("1");
  });

  it("does NOT set the done-flag and clears _seedPromise when ALL inserts fail", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);
    const dbError = new Error("transient DB error");
    mockStore.createCustomTeam.mockRejectedValue(dbError);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() => expect(mockLog.warn).toHaveBeenCalled());
    // All inserts failed → done-flag must NOT be set so the next mount can retry.
    expect(localStorage.getItem(demoSeedDoneKey)).not.toBe("1");
    // _seedPromise was cleared by the catch handler — a new mount retries seeding.
    mockStore.createCustomTeam.mockResolvedValue("ct_some_id");
    renderHook(() => useSeedDemoTeamsFn());
    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(
        DEMO_TEAMS.length * 2, // first round (all failed) + second round (all succeed)
      ),
    );
    expect(localStorage.getItem(demoSeedDoneKey)).toBe("1");
  });

  it("finishes on the next launch when the app was closed halfway", async () => {
    localStorage.setItem(demoSeedDoneKey, "started");
    const [complete, withoutPlayers, ...missing] = DEMO_TEAMS;
    mockStore.listCustomTeams.mockResolvedValue([
      { id: complete.demoId, name: complete.name, roster: { lineup: [{ id: "p1" }] } },
      { id: withoutPlayers.demoId, name: withoutPlayers.name, roster: { lineup: [] } },
    ]);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() => expect(localStorage.getItem(demoSeedDoneKey)).toBe("1"));
    expect(mockStore.updateCustomTeam).toHaveBeenCalledExactlyOnceWith(withoutPlayers.demoId, {
      roster: expect.objectContaining({
        lineup: expect.arrayContaining([expect.objectContaining({ role: "batter" })]),
      }),
    });
    expect(mockStore.createCustomTeam.mock.calls.map(([, meta]) => meta.id)).toEqual(
      missing.map(({ demoId }) => demoId),
    );
  });

  it("does not bring a deleted starter team back when the user has a team with another's name", async () => {
    localStorage.setItem(demoSeedDoneKey, "started");
    mockStore.listCustomTeams.mockResolvedValue(
      DEMO_TEAMS.map(({ name }, i) => ({ id: `ct_own_${i}`, name: name.toUpperCase() })),
    );
    renderHook(() => useSeedDemoTeamsFn());
    await waitFor(() => expect(localStorage.getItem(demoSeedDoneKey)).toBe("1"));
    expect(mockStore.createCustomTeam).not.toHaveBeenCalled();
  });

  it("tells open team lists when the teams are there", async () => {
    mockStore.listCustomTeams.mockResolvedValue([]);
    const listener = vi.fn();
    const stopped = vi.fn();
    onDemoTeamsSeeded(listener);
    onDemoTeamsSeeded(stopped)();

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() => expect(listener).toHaveBeenCalledOnce());
    expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length);
    expect(stopped).not.toHaveBeenCalled();
  });

  it("brings the teams of an earlier version up to date, and tells open team lists", async () => {
    localStorage.setItem(demoSeedDoneKey, "1");
    const { teams, players } = oldDemoTeams();
    mockStore.getCustomTeam.mockImplementation((id: string) =>
      Promise.resolve({
        ...teams.find((team) => team.id === id),
        roster: assembleRoster(players.filter(({ teamId }) => teamId === id)),
      }),
    );
    const listener = vi.fn();
    onDemoTeamsSeeded(listener);

    renderHook(() => useSeedDemoTeamsFn());

    await waitFor(() => expect(listener).toHaveBeenCalledOnce());
    expect(mockStore.createCustomTeam).not.toHaveBeenCalled();
    expect(mockStore.updateCustomTeam.mock.calls.map(([id]) => id)).toEqual(
      DEMO_TEAMS.map(({ demoId }) => demoId),
    );
  });

  it("clears the in-flight promise on transient listCustomTeams failure so the next mount retries", async () => {
    // First mount: DB unavailable — the catch handler automatically clears _seedPromise.
    mockStore.listCustomTeams.mockRejectedValueOnce(new Error("DB unavailable"));

    renderHook(() => useSeedDemoTeamsFn());
    await waitFor(() => expect(mockLog.warn).toHaveBeenCalled());

    // No manual reset needed — the catch handler already cleared _seedPromise.
    // Second mount: DB recovered — should now seed teams.
    mockStore.listCustomTeams.mockResolvedValue([]);

    renderHook(() => useSeedDemoTeamsFn());
    await waitFor(() =>
      expect(mockStore.createCustomTeam).toHaveBeenCalledTimes(DEMO_TEAMS.length),
    );
  });
});
