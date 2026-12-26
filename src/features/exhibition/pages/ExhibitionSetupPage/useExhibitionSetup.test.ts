import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { useExhibitionSetup } from "./useExhibitionSetup";

vi.mock("@shared/hooks/useCustomTeams", () => ({ useCustomTeams: vi.fn() }));

const teamsAre = (...ids: string[]) =>
  vi.mocked(useCustomTeams).mockReturnValue({
    teams: ids.map((id) => ({ id, name: id, roster: { lineup: [], bench: [], pitchers: [] } })),
    loading: false,
  } as unknown as ReturnType<typeof useCustomTeams>);

const setup = () => renderHook(() => useExhibitionSetup(vi.fn()));

it("picks two different teams when the starter teams arrive one at a time", () => {
  teamsAre();
  const { result, rerender } = setup();
  teamsAre("legends");
  rerender();
  // The newest team comes first in the list. The one already on screen stays where it is.
  teamsAre("rockets", "legends");
  rerender();
  expect(result.current.customAwayId).toBe("legends");
  expect(result.current.customHomeId).toBe("rockets");
  expect(result.current.isSameTeam).toBe(false);
});

it("keeps the user's choice when more teams arrive", () => {
  teamsAre("legends", "rockets", "comets");
  const { result, rerender } = setup();
  act(() => result.current.setCustomAwayId("comets"));
  act(() => result.current.setCustomHomeId("legends"));
  teamsAre("new", "legends", "rockets", "comets");
  rerender();
  expect(result.current.customAwayId).toBe("comets");
  expect(result.current.customHomeId).toBe("legends");
});

it("still warns when the user picks the same team twice", () => {
  teamsAre("legends", "rockets");
  const { result } = setup();
  act(() => result.current.setCustomHomeId("legends"));
  expect(result.current.isSameTeam).toBe(true);
});

it("falls back to a default when the chosen team is gone", () => {
  teamsAre("legends", "rockets", "comets");
  const { result, rerender } = setup();
  act(() => result.current.setCustomHomeId("comets"));
  teamsAre("legends", "rockets");
  rerender();
  expect(result.current.customHomeId).toBe("rockets");
});

it("starts with the time of day of the last game that was set up", () => {
  teamsAre("legends", "rockets");
  const { result, unmount } = setup();
  expect(result.current.timeOfDay).toBe("day");
  act(() => result.current.setTimeOfDay("sunset"));
  unmount();
  expect(setup().result.current.timeOfDay).toBe("sunset");
  localStorage.clear();
});

it("goes by the 3D setting when the time of the last game can't be read", () => {
  teamsAre("legends", "rockets");
  localStorage.setItem("exhibitionTimeOfDay", JSON.stringify("noon"));
  expect(setup().result.current.timeOfDay).toBe("day");
  localStorage.clear();
});
