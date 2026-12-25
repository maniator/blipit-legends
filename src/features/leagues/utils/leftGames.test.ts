import { readStored } from "@feat/league/utils/seasonLock";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mayReplayLeftGame, mayReplayLeftGames } from "./leftGames";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
vi.mock("@feat/league/utils/seasonLock", () => ({ readStored: vi.fn() }));
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({ keptLeagueGame: vi.fn() }));

const mine = { seasonId: "s_1", userSeasonTeamId: "mine" };
const game = (id: string, home: string, status = "scheduled") => ({
  id,
  gameDay: 0,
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
      .mockImplementation((id) =>
        ids.includes(id) ? { score: [0, 0], inning: 3, choice: "watch" } : null,
      );

  beforeEach(() => {
    confirm.mockReset().mockReturnValue(false);
    vi.mocked(readStored).mockResolvedValue([
      game("sg_mine", "mine"),
      { ...game("sg_later", "mine"), gameDay: 1 },
      game("sg_z", "z"),
      game("sg_a", "a"),
      game("sg_b", "b"),
      game("sg_done", "c", "completed"),
    ]);
  });
  afterEach(() => vi.clearAllMocks());

  it("asks nothing when no game that would be simulated was left", async () => {
    left("sg_mine", "sg_done", "sg_z");
    expect(await mayReplayLeftGames(mine)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("asks before games that were left are played again", async () => {
    left("sg_a", "sg_b");
    expect(await mayReplayLeftGames(mine)).toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("2 league games"));
    confirm.mockReturnValue(true);
    expect(await mayReplayLeftGames({ seasonId: "s_1", userSeasonTeamId: null })).toBe(true);
  });

  it("asks about every playoff game of the day of the player's next one, but not later", async () => {
    vi.mocked(readStored).mockResolvedValue([
      game("s_1:east-semi1:1", "mine"),
      game("s_1:west-semi1:1", "a"),
      { ...game("s_1:west-semi1:2", "a"), gameDay: 1 },
    ]);
    left("s_1:east-semi1:1", "s_1:west-semi1:1", "s_1:west-semi1:2");
    expect(await mayReplayLeftGames({ ...mine, withPlayoffs: true })).toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("You left a league game"));
  });

  it("includes the player's own game when that is simulated, and what follows it", async () => {
    left("sg_mine", "sg_later", "sg_z");
    await mayReplayLeftGames({ ...mine, ownGameId: "sg_mine" });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("2 league games"));
  });

  it("asks about a single game only when that one was left", () => {
    left("sg_a");
    expect(mayReplayLeftGame("sg_b")).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(mayReplayLeftGame("sg_a")).toBe(false);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("a league game partway"));
  });

  it("doesn't stand in the way when the games can't be read", async () => {
    vi.mocked(readStored).mockRejectedValue(new Error("no database"));
    expect(await mayReplayLeftGames({ seasonId: "s_1", userSeasonTeamId: null })).toBe(true);
  });
});
