import * as React from "react";

import { GameContext } from "@feat/gameplay/context/index";
import * as progress from "@feat/leagues/storage/seasonGameProgress";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import { useSeasonGameProgress } from "./useSeasonGameProgress";

const play = (seasonGameId: string | undefined) =>
  renderHook(
    ({ session }) =>
      useSeasonGameProgress(
        { current: seasonGameId },
        { strategy: "balanced", managedTeam: null, managerMode: false },
        session,
      ),
    {
      initialProps: { session: 1 },
      wrapper: ({ children }: React.PropsWithChildren) => (
        <GameContext.Provider value={makeContextValue({ inning: 2 })}>
          {children}
        </GameContext.Provider>
      ),
    },
  );

describe("useSeasonGameProgress", () => {
  const dropClosed = vi.spyOn(progress, "dropClosedSeasonGames");
  beforeEach(() => {
    localStorage.clear();
    dropClosed.mockReset().mockResolvedValue(undefined);
  });

  it("keeps the season game and tidies up the ones that are closed", () => {
    play("sg_1");
    expect(progress.readSeasonGameProgress("sg_1")?.stateSnapshot.state.inning).toBe(2);
    expect(dropClosed).toHaveBeenCalledOnce();
  });

  it("does neither for other games", () => {
    play(undefined).unmount();
    expect(progress.lastSeasonGameId()).toBeNull();
    expect(dropClosed).not.toHaveBeenCalled();
  });
});
