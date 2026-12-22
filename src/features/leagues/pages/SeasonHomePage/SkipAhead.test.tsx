import { playAhead, type PlayAheadInput } from "@feat/league/storage/leagueStore";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SkipAhead from "./SkipAhead";

vi.mock("@feat/league/storage/leagueStore", () => ({ playAhead: vi.fn() }));
vi.mock("@feat/leagues/utils/leftGames", () => ({ mayReplayLeftGames: vi.fn() }));

const onPlaying = vi.fn();
let run: PlayAheadInput;
let finish: (result: { gamesSimulated: number }) => void;
let fail: (error: Error) => void;

const open = (props: Partial<React.ComponentProps<typeof SkipAhead>> = {}) =>
  render(
    <SkipAhead
      seasonId="s_1"
      managesTeam={false}
      daysLeft={14}
      disabled={false}
      onPlaying={onPlaying}
      {...props}
    />,
  );
const click = (testId: string) => act(async () => fireEvent.click(screen.getByTestId(testId)));
const report = (played: number, total: number) =>
  act(async () => run.onProgress?.({ played, total }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(mayReplayLeftGames).mockResolvedValue(true);
  vi.mocked(playAhead).mockImplementation((input) => {
    run = input;
    return new Promise((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("SkipAhead", () => {
  it("plays a week once, shows how far it is and then says what it did", async () => {
    open();
    const button = screen.getByTestId("play-week-button");
    fireEvent.click(button);
    fireEvent.click(button);
    await act(async () => {});
    expect(playAhead).toHaveBeenCalledOnce();
    expect(run).toMatchObject({ seasonId: "s_1", days: 7 });
    expect(onPlaying).toHaveBeenLastCalledWith(true);

    await report(3, 28);
    expect(screen.getByRole("progressbar", { name: "Played 3 of 28 games" })).toHaveValue(3);
    expect(screen.queryByTestId("play-to-end-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("skip-ahead-stop-button")).toHaveFocus();

    await act(async () => finish({ gamesSimulated: 28 }));
    expect(screen.getByRole("status")).toHaveTextContent("Played 28 games.");
    expect(onPlaying).toHaveBeenLastCalledWith(false);
  });

  it("stops when asked", async () => {
    open();
    await click("play-to-end-button");
    expect(run.days).toBeUndefined();
    await report(0, 56);
    await click("skip-ahead-stop-button");
    expect(run.signal?.aborted).toBe(true);
    expect(screen.getByTestId("skip-ahead-stop-button")).toBeDisabled();

    await act(async () => finish({ gamesSimulated: 1 }));
    expect(screen.getByRole("status")).toHaveTextContent("Stopped after 1 game.");
  });

  it("stops when the page is left", async () => {
    const { unmount } = open();
    await click("play-to-end-button");
    unmount();
    expect(run.signal?.aborted).toBe(true);
    await act(async () => finish({ gamesSimulated: 1 }));
  });

  it("asks before it plays the games of a managed team", async () => {
    const ask = vi.fn(() => false);
    vi.stubGlobal("confirm", ask);
    open({ managesTeam: true });
    await click("play-week-button");
    expect(playAhead).not.toHaveBeenCalled();

    ask.mockReturnValue(true);
    await click("play-week-button");
    expect(playAhead).toHaveBeenCalledOnce();
  });

  it("plays nothing when the player would rather finish a game", async () => {
    vi.mocked(mayReplayLeftGames).mockResolvedValue(false);
    open();
    await click("play-week-button");
    expect(playAhead).not.toHaveBeenCalled();
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("says what went wrong, and can be tried again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    open();
    await click("play-week-button");
    await act(async () => fail(new Error("Played in another tab.")));
    expect(screen.getByRole("alert")).toHaveTextContent("Played in another tab.");
    await click("play-week-button");
    expect(playAhead).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("offers a week only while more than a week is left", () => {
    open({ daysLeft: 7 });
    expect(screen.queryByTestId("play-week-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("play-to-end-button")).toBeInTheDocument();
  });
});
