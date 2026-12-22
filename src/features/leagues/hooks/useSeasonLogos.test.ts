import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import type { SeasonTeamRecord } from "@feat/league/storage/types";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeTeam } from "@test/helpers/customTeams";

import { useSeasonLogos } from "./useSeasonLogos";

vi.mock("@feat/customTeams/storage/customTeamStore", () => ({
  CustomTeamStore: { listCustomTeams: vi.fn() },
}));

const seasonTeams = [
  { id: "st_1", customTeamId: "ct_kept", rosterSnapshot: { name: "Foxes", city: "Boise" } },
  { id: "st_2", customTeamId: "ct_gone", rosterSnapshot: { name: "Owls", city: "Reno" } },
] as unknown as SeasonTeamRecord[];

describe("useSeasonLogos", () => {
  afterEach(() => vi.clearAllMocks());

  it("uses the saved team, or the name in the season once the team is deleted", async () => {
    const kept = makeTeam({ id: "ct_kept", logo: { mascot: "bear" } });
    vi.mocked(CustomTeamStore.listCustomTeams).mockResolvedValue([kept]);
    const { result } = renderHook(() => useSeasonLogos(seasonTeams));
    expect(result.current.size).toBe(0);
    await waitFor(() => expect(result.current.size).toBe(2));
    expect(result.current.get("st_1")).toBe(kept);
    expect(result.current.get("st_2")).toEqual({ id: "ct_gone", name: "Owls", city: "Reno" });
  });

  it("still finds logos when the saved teams can't be read", async () => {
    vi.mocked(CustomTeamStore.listCustomTeams).mockRejectedValue(new Error("disk"));
    const { result } = renderHook(() => useSeasonLogos(seasonTeams));
    await waitFor(() => expect(result.current.get("st_1")?.name).toBe("Foxes"));
  });
});
