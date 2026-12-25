import type { GameView } from "@blipit/broadcast/components/ViewSwitcher";
import { sendEvent } from "@shared/utils/analytics";
import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { decisionShown } from "./managerDecisions";
import { useGameFinishedReport } from "./useGameReports";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));

const PLAYING = {
  gameActive: true,
  gameOver: false,
  wasAlreadyFinalOnLoad: false,
  managed: false,
  view: "classic" as GameView,
  isNewEngine: false,
  continued: false,
};
const watch = (initialProps: typeof PLAYING) =>
  renderHook((props) => useGameFinishedReport(props), { initialProps });

beforeEach(() => vi.mocked(sendEvent).mockClear());

it("reports a game once when its last out is made", () => {
  const { rerender } = watch(PLAYING);
  expect(sendEvent).not.toHaveBeenCalled();
  rerender({
    ...PLAYING,
    gameOver: true,
    managed: true,
    view: "broadcast",
    isNewEngine: true,
    continued: true,
  });
  rerender({ ...PLAYING, gameOver: true });
  expect(vi.mocked(sendEvent).mock.calls).toEqual([
    ["game_finished", { manager: "on", view: "broadcast", engine: "new", continued: "yes" }],
  ]);
});

it("reports each of two games played one after the other", () => {
  const { rerender } = watch(PLAYING);
  rerender({ ...PLAYING, gameOver: true });
  rerender({ ...PLAYING, gameActive: false });
  rerender(PLAYING);
  rerender({ ...PLAYING, gameOver: true });
  expect(sendEvent).toHaveBeenCalledTimes(2);
});

it("does not report a finished save, opened first or in the middle of another game", () => {
  const FINISHED = { ...PLAYING, gameOver: true, wasAlreadyFinalOnLoad: true };
  watch({ ...PLAYING, gameActive: false }).rerender(FINISHED);
  watch(PLAYING).rerender(FINISHED);
  expect(sendEvent).not.toHaveBeenCalled();
});

it("reports the manager's decisions at the end of a game, and when it is left", () => {
  const reports = () =>
    vi.mocked(sendEvent).mock.calls.filter(([name]) => name === "manager_decisions").length;
  const { rerender, unmount } = watch(PLAYING);
  decisionShown("a");
  rerender({ ...PLAYING, gameOver: true });
  expect(reports()).toBe(1);
  decisionShown("b");
  unmount();
  expect(reports()).toBe(2);
});
