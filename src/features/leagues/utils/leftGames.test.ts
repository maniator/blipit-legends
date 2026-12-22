import { readStored } from "@feat/league/utils/seasonLock";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mayReplayLeftGames } from "./leftGames";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
vi.mock("@feat/league/utils/seasonLock", () => ({ readStored: vi.fn() }));
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({ keptLeagueGame: vi.fn() }));

const game = (id: string, home: string, status = "scheduled") => ({
  id,
  status,
  homeSeasonTeamId: home,
  awaySeasonTeamId: "other",
});

describe("mayReplayLeftGames", () => {
  const confirm = vi.fn();
  vi.stubGlobal("confirm", confirm);
  const left = (...ids: string[]) =>
    vi
      .mocked(keptLeagueGame)
      .mockImplementation((id) => (ids.includes(id) ? { inning: 3, choice: "watch" } : null));

  beforeEach(() => {
    confirm.mockReset().mockReturnValue(false);
    vi.mocked(readStored).mockResolvedValue([
      game("sg_mine", "mine"),
      game("sg_a", "a"),
      game("sg_b", "b"),
      game("sg_done", "c", "completed"),
    ]);
  });
  afterEach(() => vi.clearAllMocks());

  it("asks nothing when no game that would be simulated was left", async () => {
    left("sg_mine", "sg_done");
    expect(await mayReplayLeftGames("s_1", "mine")).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks before games that were left are played again", async () => {
    left("sg_a", "sg_b");
    expect(await mayReplayLeftGames("s_1", "mine")).toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("2 league games"));
    confirm.mockReturnValue(true);
    expect(await mayReplayLeftGames("s_1", null)).toBe(true);
  });

  it("doesn't stand in the way when the games can't be read", async () => {
    vi.mocked(readStored).mockRejectedValue(new Error("no database"));
    expect(await mayReplayLeftGames("s_1", null)).toBe(true);
  });
});
