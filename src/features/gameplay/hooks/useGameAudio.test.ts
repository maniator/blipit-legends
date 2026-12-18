import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import * as announceModule from "@feat/gameplay/utils/announce";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useGameAudio } from "./useGameAudio";

afterEach(() => vi.restoreAllMocks());

describe("useGameAudio", () => {
  it("keeps the stretch log but leaves music and mute to the Classic field mixer", () => {
    const stretch = vi.spyOn(announceModule, "play7thInningStretch").mockImplementation(() => {});
    const fanfare = vi.spyOn(announceModule, "playVictoryFanfare").mockImplementation(() => {});
    const stadium = new BroadcastPacer();
    stadium.setStadiumMixer(true);
    const log = vi.fn();
    const { rerender } = renderHook(
      ({ side, final }) => useGameAudio(7, side, final, log, undefined, stadium),
      { initialProps: { side: 0, final: false } },
    );
    rerender({ side: 1, final: false });
    rerender({ side: 1, final: true });
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: "log" }));
    expect(stretch).not.toHaveBeenCalled();
    expect(fanfare).not.toHaveBeenCalled();
  });

  it("calls playVictoryFanfare when gameOver transitions false → true", () => {
    const fanfare = vi.spyOn(announceModule, "playVictoryFanfare").mockImplementation(() => {});
    const dispatchLog = vi.fn();
    const { rerender } = renderHook(({ go }) => useGameAudio(1, 0, go, dispatchLog), {
      initialProps: { go: false },
    });
    expect(fanfare).not.toHaveBeenCalled();
    rerender({ go: true });
    expect(fanfare).toHaveBeenCalledOnce();
  });

  it("does not call playVictoryFanfare when gameOver stays false", () => {
    const fanfare = vi.spyOn(announceModule, "playVictoryFanfare").mockImplementation(() => {});
    const dispatchLog = vi.fn();
    const { rerender } = renderHook(({ go }) => useGameAudio(1, 0, go, dispatchLog), {
      initialProps: { go: false },
    });
    rerender({ go: false });
    expect(fanfare).not.toHaveBeenCalled();
  });

  it("calls play7thInningStretch and logs message at inning 7, atBat 1", () => {
    const stretch = vi.spyOn(announceModule, "play7thInningStretch").mockImplementation(() => {});
    const dispatchLog = vi.fn();
    const { rerender } = renderHook(
      ({ inning, atBat }) => useGameAudio(inning, atBat, false, dispatchLog),
      { initialProps: { inning: 6, atBat: 0 } },
    );
    expect(stretch).not.toHaveBeenCalled();
    rerender({ inning: 7, atBat: 1 });
    expect(stretch).toHaveBeenCalledOnce();
    expect(dispatchLog).toHaveBeenCalledWith(expect.objectContaining({ type: "log" }));
  });
});
