import { playerLooks } from "@blipit/league";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import { makePlayer, makeTeam } from "@test/helpers/customTeams";

import { useSavedLooks } from "./useSavedLooks";

vi.mock("@feat/customTeams/storage/customTeamStore", () => ({
  CustomTeamStore: { getCustomTeam: vi.fn(), listPlayerLooks: vi.fn() },
}));
const get = vi.mocked(CustomTeamStore.getCustomTeam);
const save = (...teams: TeamWithRoster[]) =>
  get.mockImplementation(async (id) => teams.find((team) => team.id === id) ?? null);
const colors = { primary: "#ffd700", secondary: "#1d1d1f" };

beforeEach(() => {
  get.mockReset();
});

it("finds the colors and logos of the two teams", async () => {
  const logo = { mascot: "fox" };
  save(makeTeam({ id: "ct_a", name: "Eagles", abbreviation: "EAG", colors, logo }));
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  expect(result.current).toBeNull();
  await waitFor(() => expect(Object.keys(result.current ?? {})).toEqual(["ct_a"]));
  expect(result.current?.ct_a).toMatchObject({
    colors,
    abbreviation: "EAG",
    numbers: expect.any(Object),
    logo: { id: "ct_a", name: "Eagles", colors, logo },
  });
});

it("ignores colors it can't read", async () => {
  const broken = { primary: "red", secondary: "#1d1d1f" };
  save(makeTeam({ id: "ct_a", abbreviation: "EAG", colors: broken }));
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current?.ct_a.abbreviation).toBe("EAG"));
  expect(result.current?.ct_a.colors).toBeUndefined();
});

it("lets the game start in automatic colors when the teams can't be read", async () => {
  get.mockRejectedValue(new Error("no database"));
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current).toEqual({}));
});

it("still has one team's colors when the other can't be read", async () => {
  get.mockImplementation(async (id) => {
    if (id === "ct_b") throw new Error("broken");
    return makeTeam({ id, colors });
  });
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current?.ct_a.colors).toEqual(colors));
});

it("forgets the last game's teams as soon as other teams play", async () => {
  save(makeTeam({ id: "ct_a", colors }), makeTeam({ id: "ct_c", colors }));
  const { result, rerender } = renderHook(({ away }) => useSavedLooks([away, "ct_b"]), {
    initialProps: { away: "ct_a" },
  });
  await waitFor(() => expect(result.current).toHaveProperty("ct_a"));
  rerender({ away: "ct_c" });
  expect(result.current).toBeNull();
  await waitFor(() => expect(result.current).toHaveProperty("ct_c"));
});

it("has a different number for everyone on the roster, saved ones first", async () => {
  const lineup = [makePlayer({ id: "b1" }), makePlayer({ id: "b2", jerseyNumber: 42 })];
  const pitchers = [makePlayer({ id: "p1", role: "pitcher" })];
  save(makeTeam({ id: "ct_a", roster: { schemaVersion: 1, lineup, bench: [], pitchers } }));
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current?.ct_a.numbers?.b2).toBe(42));
  expect(new Set(Object.values(result.current!.ct_a.numbers!)).size).toBe(3);
});

it("finds how the players look, and leaves out looks that can't be read", async () => {
  const lineup = [makePlayer({ id: "pl_a" }), makePlayer({ id: "pl_b" })];
  const looks = playerLooks("ct_a", { hitters: lineup, pitchers: [] });
  const [seen, broken] = [looks.get("pl_a")!, { ...looks.get("pl_b")!, face: "nobody" }];
  const roster = {
    schemaVersion: 1,
    lineup: [
      { ...lineup[0], look: seen },
      { ...lineup[1], look: broken },
    ],
    pitchers: [],
  };
  save(makeTeam({ id: "ct_a", roster }));
  const { result } = renderHook(() => useSavedLooks(["ct_a", "ct_b"]));
  await waitFor(() => expect(result.current?.ct_a.players).toEqual({ pl_a: seen }));
});

it("finds how players look who are in the game but have left the team", async () => {
  const [stays, left] = [makePlayer({ id: "pl_a" }), makePlayer({ id: "pl_b" })];
  const looks = playerLooks("ct_a", { hitters: [stays, left], pitchers: [] });
  const roster = {
    schemaVersion: 1,
    lineup: [{ ...stays, look: looks.get("pl_a") }],
    pitchers: [],
  };
  save(makeTeam({ id: "ct_a", roster }));
  const find = vi.mocked(CustomTeamStore.listPlayerLooks);
  find.mockImplementation(async (ids) =>
    Object.fromEntries(ids.map((id) => [id, looks.get("pl_b")!])),
  );
  const { result } = renderHook(() =>
    useSavedLooks(["ct_a", "ct_gone"], [["pl_a", "pl_b"], ["pl_c"]]),
  );
  await waitFor(() => expect(result.current?.ct_a.players).toEqual(Object.fromEntries(looks)));
  expect(find).toHaveBeenCalledWith(["pl_b"]);
  // A deleted team's players may be on another team by now.
  expect(result.current?.ct_gone).toEqual({ players: { pl_c: looks.get("pl_b") } });
});
