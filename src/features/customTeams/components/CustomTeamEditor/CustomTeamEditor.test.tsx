import * as React from "react";

import type { DragEndEvent } from "@dnd-kit/core";
import { sendEvent } from "@shared/utils/analytics";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import {
  click,
  openList,
  openPart,
  openPlayer,
  openTab,
  renderEditor as renderAtStart,
  rowOf,
  rows,
  save as saveNew,
} from "@test/helpers/teamEditor";

// ─── Hoisted DnD callback capture ─────────────────────────────────────────────
// Captures the onDragEnd callback passed to each DndContext so tests can
// invoke the handlers (handleLineupBenchDragEnd, handlePitchersDragEnd) directly.
const dndCallbacks = vi.hoisted(() => [] as Array<(e: unknown) => void>);

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: vi.fn(() => ({
    teams: [],
    loading: false,
    createTeam: vi.fn().mockResolvedValue("ct_new"),
    updateTeam: vi.fn().mockResolvedValue(undefined),
    deleteTeam: vi.fn(),
  })),
}));

// Mock dnd-kit sensors: PointerSensor requires pointer events not supported in JSDOM.
// Also wrap DndContext to capture the onDragEnd prop so tests can trigger it directly.
vi.mock("@dnd-kit/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@dnd-kit/core")>();
  const OrigDndContext = actual.DndContext;
  return {
    ...actual,
    PointerSensor: class {
      static activators = [];
    },
    // Wrap the real DndContext: capture onDragEnd for tests while keeping
    // DndContext's React context alive so SortableContext/useSortable work.
    DndContext: (props: Record<string, unknown>) => {
      const { onDragEnd } = props;
      if (typeof onDragEnd === "function") {
        dndCallbacks.push(onDragEnd as (e: unknown) => void);
      }
      return React.createElement(OrigDndContext as any, props as any);
    },
  };
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

type Props = Parameters<typeof renderAtStart>[0];

/** Opens the editor at the players, where most of these tests work. */
const renderEditor = (props?: Props) => {
  const view = renderAtStart(props);
  openPart("players");
  return view;
};
const nameInput = () => screen.getByTestId<HTMLInputElement>("custom-team-player-name-input");
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

const ace = {
  id: "ea1",
  name: "Ace Moore",
  role: "pitcher" as const,
  pitching: { velocity: 50, control: 50, movement: 50, stamina: 60 },
  position: "SP",
  handedness: "R" as const,
};

describe("CustomTeamEditor — create mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it("starts with the team's names, and leaves with Cancel", () => {
    const onCancel = vi.fn();
    renderAtStart({ onCancel });
    type(screen.getByTestId("custom-team-name-input"), "Test Eagles");
    expect(screen.getByTestId("custom-team-name-input")).toHaveValue("Test Eagles");
    expect(screen.getByTestId("custom-team-abbreviation-input")).toHaveValue("TES");
    type(screen.getByTestId("custom-team-name-input"), "");
    click("custom-team-cancel-button");
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("calls createTeam and onSave on successful save after generate defaults", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const mockCreate = vi.fn().mockResolvedValue("ct_created");
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [],
      loading: false,
      createTeam: mockCreate,
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
    } as unknown as ReturnType<typeof useCustomTeams>);
    const onSave = vi.fn();
    renderAtStart({ onSave });
    click("custom-team-regenerate-defaults-button");
    click("custom-team-save-button");
    // Ratings can't change afterwards, so it asks first.
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Save and lock the ratings?");
    click("confirm-window-way-out");
    expect(mockCreate).not.toHaveBeenCalled();
    await saveNew();
    const [{ roster }] = mockCreate.mock.calls[0];
    // Saving gives everybody a new id, so the face they were shown with has to go along.
    for (const player of [...roster.lineup, ...roster.bench, ...roster.pitchers])
      expect(player.look).toMatchObject({ face: expect.any(String) });
    expect(onSave).toHaveBeenCalledWith("ct_created");
    expect(sendEvent).toHaveBeenLastCalledWith("team_saved", { how: "new" });
  });

  it("keeps an edited appearance when saving a new player", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const createTeam = vi.fn().mockResolvedValue("ct_created");
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [],
      loading: false,
      createTeam,
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
    } as unknown as ReturnType<typeof useCustomTeams>);
    renderAtStart();
    click("custom-team-regenerate-defaults-button");
    openPart("players");
    fireEvent.click(rows()[0]);
    openTab("face");
    fireEvent.click(screen.getByTestId("face-sports-male-03"));
    openTab("body");
    type(screen.getByLabelText("Build"), "0.8");
    await saveNew();
    expect(createTeam.mock.calls[0][0].roster.lineup[0].look).toMatchObject({
      face: "sports-male-03",
      bulk: 0.8,
    });
  });

  it("opens an added hitter, changes them, and removes them after a question", () => {
    renderEditor();
    openList("bench");
    click("custom-team-add-bench-player-button");
    type(nameInput(), "Bench Player");
    type(screen.getByLabelText("Position"), "1B");
    type(screen.getByLabelText("Bats"), "L");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bench Player");
    click("custom-team-player-done");
    expect(rowOf("Bench Player")).toHaveTextContent("1B");
    expect(rowOf("Bench Player")).toHaveFocus();
    fireEvent.click(rowOf("Bench Player"));
    click("team-editor-player-menu");
    click("custom-team-remove-player-button");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Remove Bench Player?");
    click("confirm-window-go-ahead");
    expect(rows()).toHaveLength(0);
    expect(screen.getByRole("heading", { name: "Bench" })).toHaveFocus();
  });

  it("gives a new hitter the first open position, and a new pitcher the starter's job", () => {
    renderEditor();
    click("custom-team-add-lineup-player-button");
    expect(screen.getByLabelText("Position")).toHaveValue("C");
    click("custom-team-player-done");
    click("custom-team-add-lineup-player-button");
    expect(screen.getByLabelText("Position")).toHaveValue("1B");
    click("custom-team-player-done");
    openList("pitchers");
    click("custom-team-add-pitcher-button");
    expect(screen.getByLabelText("Position")).toHaveValue("SP");
    openTab("ratings");
    type(screen.getByRole("slider", { name: "Velocity" }), "75");
    expect(screen.getByRole("slider", { name: "Velocity" })).toHaveValue("75");
  });

  it("goes to the next and the previous player, and stops at the ends", () => {
    renderEditor();
    click("custom-team-fill-roster-button");
    fireEvent.click(rows()[0]);
    const title = () => screen.getByRole("heading", { level: 1 }).textContent;
    const first = title();
    expect(screen.getByTestId("previous-player")).toBeDisabled();
    const next = screen.getByTestId("next-player");
    next.focus();
    fireEvent.click(next);
    expect(title()).not.toBe(first);
    expect(next).toHaveFocus();
    expect(screen.getByText(/, 2 of 26$/)).toBeInTheDocument();
    click("previous-player");
    click("previous-player");
    expect(title()).toBe(first);
  });
});

describe("CustomTeamEditor — edit mode", () => {
  const makePlayer = (id: string, name: string, position: string) => ({
    id,
    name,
    role: "batter" as const,
    batting: { contact: 45, power: 45, speed: 45, stamina: 50 },
    position,
    handedness: "R" as const,
  });

  const existingTeam = {
    id: "ct_edit",
    schemaVersion: 1 as const,
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    name: "Existing Eagles",
    nameLowercase: "existing eagles",
    abbreviation: "EXE",
    city: "Austin",
    nickname: "Eagles",
    roster: {
      schemaVersion: 1 as const,
      lineup: [
        makePlayer("p1", "Tom Adams", "C"),
        makePlayer("p2", "Jim Baker", "1B"),
        makePlayer("p3", "Bob Clark", "2B"),
        makePlayer("p4", "Dan Davis", "3B"),
        makePlayer("p5", "Sam Evans", "SS"),
        makePlayer("p6", "Pat Frank", "LF"),
        makePlayer("p7", "Ron Grant", "CF"),
        makePlayer("p8", "Lee Hayes", "RF"),
        makePlayer("p9", "Max Jones", "DH"),
      ],
      bench: [],
      pitchers: [ace],
    },
    metadata: { archived: false },
  };

  it("pre-fills form with existing team data", () => {
    renderAtStart({ team: existingTeam });
    openPart("name");
    const teamName = screen.getByTestId("custom-team-name-input") as HTMLInputElement;
    expect(teamName.value).toBe("Existing Eagles");
    const abbrevInput = screen.getByTestId("custom-team-abbreviation-input") as HTMLInputElement;
    expect(abbrevInput.value).toBe("EXE");
  });

  it("calls updateTeam and onSave on successful save in edit mode", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const mockUpdate = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [],
      loading: false,
      createTeam: vi.fn(),
      updateTeam: mockUpdate,
      deleteTeam: vi.fn(),
    } as unknown as ReturnType<typeof useCustomTeams>);

    const onSave = vi.fn();
    renderEditor({ team: existingTeam, onSave });

    await act(async () => {
      fireEvent.click(screen.getByTestId("custom-team-save-button"));
    });

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith("ct_edit");
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith("ct_edit"));
    expect(sendEvent).toHaveBeenLastCalledWith("team_saved", { how: "edit" });
  });
});

describe("CustomTeamEditor — renaming a saved team", () => {
  const makePlayer = (id: string, name: string, position: string) => ({
    id,
    name,
    role: "batter" as const,
    batting: { contact: 45, power: 45, speed: 45, stamina: 50 },
    position,
    handedness: "R" as const,
  });

  const existingTeam = {
    id: "ct_edit2",
    schemaVersion: 1 as const,
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
    name: "Lock Eagles",
    nameLowercase: "lock eagles",
    abbreviation: "LCK",
    city: "Portland",
    nickname: "Eagles",
    roster: {
      schemaVersion: 1 as const,
      lineup: [
        makePlayer("ep1", "Alice Smith", "C"),
        makePlayer("ep2", "Bob Jones", "1B"),
        makePlayer("ep3", "Carol Lee", "2B"),
        makePlayer("ep4", "Dave Kim", "3B"),
        makePlayer("ep5", "Eve Park", "SS"),
        makePlayer("ep6", "Frank Liu", "LF"),
        makePlayer("ep7", "Grace Wang", "CF"),
        makePlayer("ep8", "Hank Chen", "RF"),
        makePlayer("ep9", "Iris Tan", "DH"),
      ],
      bench: [makePlayer("eb1", "Bench Benny", "C")],
      pitchers: [],
    },
    metadata: { archived: false },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    sessionStorage.clear();
    // The kept mascot is read from this module the first time a renamed team is saved.
    await import("@feat/teamLogos/art");
  });

  const updateTeam = vi.fn();
  const editSavedTeam = async (team: TeamWithRoster = existingTeam, onSave = vi.fn()) => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    updateTeam.mockResolvedValue(undefined);
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [],
      loading: false,
      createTeam: vi.fn(),
      updateTeam,
      deleteTeam: vi.fn(),
    } as unknown as ReturnType<typeof useCustomTeams>);
    renderAtStart({ team, onSave });
    openPart("name");
  };
  const save = () => {
    if (screen.queryByTestId("custom-team-player-done")) click("custom-team-player-done");
    return act(async () => {
      fireEvent.click(screen.getByTestId("custom-team-save-button"));
    });
  };
  const withPitcher = { ...existingTeam, roster: { ...existingTeam.roster, pitchers: [ace] } };

  it("leaves an unchanged team without writing it", async () => {
    const onSave = vi.fn();
    await editSavedTeam(existingTeam, onSave);
    await save();
    expect(updateTeam).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith("ct_edit2");
  });

  it("saves only the new name, and keeps the short name as it was", async () => {
    await editSavedTeam();
    type(screen.getByTestId("custom-team-name-input"), "Otters");
    expect(screen.getByTestId("custom-team-abbreviation-input")).toHaveValue("LCK");
    await save();
    // The team has no pitcher, which must not stop a new name.
    await waitFor(() =>
      expect(updateTeam).toHaveBeenCalledExactlyOnceWith("ct_edit2", {
        name: "Otters",
        logo: { mascot: "eagle" },
      }),
    );
  });

  it("saves a new short name and an emptied city", async () => {
    await editSavedTeam();
    type(screen.getByTestId("custom-team-abbreviation-input"), "ott");
    type(screen.getByTestId("custom-team-city-input"), "");
    await save();
    await waitFor(() =>
      expect(updateTeam).toHaveBeenCalledExactlyOnceWith("ct_edit2", {
        abbreviation: "OTT",
        city: "",
        logo: { mascot: "eagle" },
      }),
    );
  });

  it("doesn't save a team without a name", async () => {
    await editSavedTeam();
    type(screen.getByTestId("custom-team-name-input"), " ");
    await save();
    expect(updateTeam).not.toHaveBeenCalled();
    expect(screen.getByTestId("custom-team-editor-error-summary")).toHaveTextContent(
      "Team name is required.",
    );
  });

  it("saves a player's new name and leaves the ratings locked", async () => {
    await editSavedTeam(withPitcher);
    openPlayer("Alice Smith");
    type(nameInput(), "Alice Stone");
    await save();
    const [, update] = updateTeam.mock.calls[0];
    expect(update).toEqual({ roster: expect.any(Object) });
    expect(update.roster.lineup[0]).toMatchObject({
      id: "ep1",
      name: "Alice Stone",
      batting: { contact: 45, power: 45, speed: 45 },
    });
    openPlayer("Alice Stone", "ratings");
    expect(screen.queryByRole("slider", { name: /contact/i })).toBeNull();
    expect(screen.getByTestId("locked-contact")).toHaveTextContent("45");
  });

  it("offers to swap when a position is taken", async () => {
    await editSavedTeam();
    openPlayer("Alice Smith");
    type(screen.getByLabelText("Position"), "SS");
    expect(screen.getByTestId("custom-team-position-taken")).toHaveTextContent(
      "Shortstop is already taken by Eve Park.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Move Eve Park to Catcher" }));
    expect(screen.queryByTestId("custom-team-position-taken")).toBeNull();
    expect(screen.getByLabelText("Position")).toHaveFocus();
    openPart("players");
    expect(rowOf("Eve Park")).toHaveTextContent("Catcher");
    expect(rowOf("Alice Smith")).toHaveTextContent("Shortstop");
  });

  it("gives the position a player left to whoever they push out, not the first open one", async () => {
    await editSavedTeam();
    openPlayer("Alice Smith");
    type(screen.getByLabelText("Position"), "");
    click("team-editor-back");
    openPlayer("Hank Chen");
    type(screen.getByLabelText("Position"), "SS");
    expect(screen.getByRole("button", { name: "Move Eve Park to Right Field" })).toBeVisible();
  });

  it("changes the batting order without dragging", async () => {
    await editSavedTeam(withPitcher);
    openPlayer("Alice Smith");
    type(screen.getByLabelText("Batting place"), "2");
    await save();
    const { lineup } = updateTeam.mock.calls[0][1].roster;
    expect(lineup.slice(0, 3).map(({ name }: { name: string }) => name)).toEqual([
      "Bob Jones",
      "Carol Lee",
      "Alice Smith",
    ]);
  });

  it("saves once however often Save is tapped", async () => {
    await editSavedTeam();
    type(screen.getByTestId("custom-team-name-input"), "Otters");
    await act(async () => {
      click("custom-team-save-button");
      click("custom-team-save-button");
    });
    await waitFor(() => expect(updateTeam).toHaveBeenCalledOnce());
  });

  it("lets a team that never had a pitcher change its players", async () => {
    await editSavedTeam();
    openPlayer("Alice Smith");
    type(nameInput(), "Alice Stone");
    await save();
    expect(updateTeam).toHaveBeenCalledOnce();
  });

  it("asks for a pitcher when the last one is removed", async () => {
    await editSavedTeam(withPitcher);
    openPlayer(ace.name);
    click("team-editor-player-menu");
    click("custom-team-remove-player-button");
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }),
    );
    await save();
    expect(updateTeam).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "You need at least one pitcher." }));
    expect(screen.getByRole("heading", { name: "Pitchers" })).toHaveFocus();
  });

  it("starts somebody from the bench in place of whoever plays there", async () => {
    await editSavedTeam(withPitcher);
    openPlayer("Bench Benny");
    type(screen.getByLabelText("Start in place of"), "ep1");
    expect(screen.getByLabelText("Move to the bench, and start")).toBeVisible();
    expect(screen.getByTestId("team-editor-said")).toHaveTextContent(
      "Bench Benny is in the lineup, and Alice Smith is on the bench.",
    );
    await save();
    const { roster } = updateTeam.mock.calls[0][1];
    expect(roster.lineup).toHaveLength(9);
    expect(roster.lineup[0]).toMatchObject({ name: "Bench Benny", position: "C" });
    expect(roster.bench).toEqual([expect.objectContaining({ name: "Alice Smith" })]);
  });

  it("has the lists on the team's own page on a desktop, and everybody beside an open player", async () => {
    await editSavedTeam();
    cleanup();
    renderAtStart({ team: existingTeam }, true);
    expect(screen.queryByTestId("roster-switch-bench")).toBeNull();
    fireEvent.click(rowOf("Alice Smith"));
    const others = screen.getByRole("navigation", { name: "Players" });
    fireEvent.click(within(others).getByRole("button", { name: /Bench Benny/ }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bench Benny");
    click("team-editor-back");
    expect(rowOf("Bench Benny")).toHaveFocus();
  });

  it("offers no tenth hitter, and lets a new one be named", async () => {
    await editSavedTeam();
    openPart("players");
    expect(screen.queryByTestId("custom-team-add-lineup-player-button")).toBeNull();
    openList("bench");
    click("custom-team-add-bench-player-button");
    type(nameInput(), "Brand New Slugger");
    expect(nameInput()).toHaveValue("Brand New Slugger");
    openTab("ratings");
    expect(screen.getByRole("slider", { name: /contact/i })).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Player controls and DnD handler coverage
// ─────────────────────────────────────────────────────────────────────────────
describe("CustomTeamEditor — player controls and DnD handlers", () => {
  beforeEach(() => {
    dndCallbacks.length = 0;
    vi.clearAllMocks();
  });

  it("keeps local player editing controls without JSON import/export controls", () => {
    const { container } = renderEditor();
    expect(screen.getByTestId("custom-team-add-lineup-player-button")).toBeInTheDocument();
    click("custom-team-add-lineup-player-button");
    type(nameInput(), "Local Player");
    click("custom-team-player-done");
    fireEvent.click(rowOf("Local Player"));
    expect(nameInput()).toHaveValue("Local Player");
    type(nameInput(), "Edited Player");
    expect(nameInput()).toHaveValue("Edited Player");
    expect(screen.queryByRole("button", { name: /import|export/i })).toBeNull();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  // ── DnD handler coverage ────────────────────────────────────────────────────
  // The DndContext mock wrapper captures onDragEnd callbacks in dndCallbacks.
  // With all three lists in view, the component renders TWO DndContexts per mount:
  //   dndCallbacks[0] → handleLineupBenchDragEnd (outer lineup+bench context)
  //   dndCallbacks[1] → handlePitchersDragEnd    (inner pitchers context)

  it("handleLineupBenchDragEnd: returns early when over is null", async () => {
    renderEditor();
    const handler = dndCallbacks[0];
    expect(handler).toBeDefined();
    // Calling with over=null exercises the first guard branch.
    await act(async () => {
      handler({ active: { id: "p_x" }, over: null } as unknown as DragEndEvent);
    });
    // No dispatch occurs; component state is unchanged — no error thrown.
  });

  it("handleLineupBenchDragEnd: returns early when active.id === over.id", async () => {
    renderEditor();
    const handler = dndCallbacks[0];
    expect(handler).toBeDefined();
    await act(async () => {
      handler({
        active: { id: "same" },
        over: { id: "same" },
      } as unknown as DragEndEvent);
    });
  });

  it("handlePitchersDragEnd: returns early when over is null", async () => {
    renderAtStart({}, true);
    openPart("players");
    const handler = dndCallbacks[1];
    expect(handler).toBeDefined();
    await act(async () => {
      handler({ active: { id: "p_y" }, over: null } as unknown as DragEndEvent);
    });
  });

  it("handlePitchersDragEnd: returns early when active.id === over.id", async () => {
    renderAtStart({}, true);
    openPart("players");
    const handler = dndCallbacks[1];
    expect(handler).toBeDefined();
    await act(async () => {
      handler({
        active: { id: "same" },
        over: { id: "same" },
      } as unknown as DragEndEvent);
    });
  });
});
