import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { makeTeam } from "@test/helpers/customTeams";

import { useSavedLooks } from "./useSavedLooks";

vi.mock("@feat/customTeams/storage/customTeamStore", () => ({
  CustomTeamStore: { listCustomTeams: vi.fn() },
}));
const list = vi.mocked(CustomTeamStore.listCustomTeams);
const colors = { primary: "#ffd700", secondary: "#1d1d1f" };

beforeEach(() => {
  list.mockReset();
});

it("finds the colors and logos of the two teams, archived ones included", async () => {
  list.mockResolvedValue([
    makeTeam({ id: "ct_a", name: "Eagles", abbreviation: "EAG", colors, logo: { mascot: "fox" } }),
    makeTeam({ id: "ct_other", colors }),
  ]);
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  expect(result.current).toBeNull();
  await waitFor(() => expect(Object.keys(result.current ?? {})).toEqual(["ct_a"]));
  expect(result.current?.ct_a).toMatchObject({
    colors,
    abbreviation: "EAG",
    logo: { id: "ct_a", name: "Eagles", colors, logo: { mascot: "fox" } },
  });
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ includeArchived: true }));
});

it("ignores colors it can't read", async () => {
  const broken = { primary: "red", secondary: "#1d1d1f" };
  list.mockResolvedValue([makeTeam({ id: "ct_a", abbreviation: "EAG", colors: broken })]);
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current?.ct_a.abbreviation).toBe("EAG"));
  expect(result.current?.ct_a.colors).toBeUndefined();
});

it("lets the game start in automatic colors when the teams can't be read", async () => {
  list.mockRejectedValue(new Error("no database"));
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current).toEqual({}));
});

it("forgets the last game's teams as soon as other teams play", async () => {
  list.mockResolvedValue([makeTeam({ id: "ct_a", colors }), makeTeam({ id: "ct_c", colors })]);
  const { result, rerender } = renderHook(({ away }) => useSavedLooks([away, "ct_b"]), {
    initialProps: { away: "ct_a" },
  });
  await waitFor(() => expect(result.current).toHaveProperty("ct_a"));
  rerender({ away: "ct_c" });
  expect(result.current).toBeNull();
  await waitFor(() => expect(result.current).toHaveProperty("ct_c"));
});
