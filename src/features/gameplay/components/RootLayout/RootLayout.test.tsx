import * as React from "react";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@feat/gameplay/components/Game/ErrorBoundary", () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="error-boundary">{children}</div>
  ),
}));

vi.mock("@shared/hooks/useServiceWorkerUpdate", () => ({
  useServiceWorkerUpdate: vi.fn(),
}));

vi.mock("@shared/hooks/useSeedDemoTeams", () => ({
  useSeedDemoTeams: vi.fn(),
}));

vi.mock("@storage/db", () => ({
  getDbUpgradeError: vi.fn(() => null),
  subscribeToDbUpgradeError: () => () => undefined,
}));

import UpdateButton from "@shared/components/UpdateButton";
import { useServiceWorkerUpdate } from "@shared/hooks/useServiceWorkerUpdate";
import { setGameMoment } from "@shared/utils/gameMoment";
import { keepGameWhenAsked } from "@shared/utils/keepGame";

import { getDbUpgradeError } from "@storage/db";
import { dismissUnsaved, watchOpening, watchWrites } from "@storage/deviceSpace";

import RootLayout from "./index";

const mockUseUpdate = vi.mocked(useServiceWorkerUpdate);
const closeNotice = vi.fn();
const openNotice = vi.fn();
const updateNow = vi.fn();

/** What the hook says: nothing new, a notice to show, or one that was closed. */
const updateIs = (state: "none" | "new" | "put off") =>
  mockUseUpdate.mockReturnValue({
    isWaiting: state !== "none",
    isNoticeOpen: state === "new",
    release: {
      version: "99.0.0",
      sha: "abc1234",
      releases: [{ version: "99.0.0", notes: ["Bats."] }],
    },
    closeNotice,
    openNotice,
    updateNow,
  });

function renderLayout(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route
            path="/"
            element={
              <div data-testid="child">
                <UpdateButton />
              </div>
            }
          />
          <Route path="/game" element={<UpdateButton />} />
          <Route path="/contact" element={<div data-testid="contact">contact</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("RootLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateIs("none");
  });

  it("renders children via Outlet inside the ErrorBoundary", () => {
    renderLayout();
    expect(screen.getByTestId("error-boundary")).toBeInTheDocument();
    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("replaces every page but the contact page when the data can't be upgraded", () => {
    vi.mocked(getDbUpgradeError).mockReturnValue({ code: "DM4" });
    const { unmount } = renderLayout();
    expect(screen.getByTestId("data-upgrade-failed")).toBeInTheDocument();
    expect(screen.queryByTestId("child")).not.toBeInTheDocument();
    unmount();

    renderLayout("/contact");
    expect(screen.getByTestId("contact")).toBeInTheDocument();
    vi.mocked(getDbUpgradeError).mockReturnValue(null);
  });

  const banner = () => screen.queryByTestId("update-banner");
  const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  it("says nothing without a new version", () => {
    renderLayout("/game");
    expect(banner()).not.toBeInTheDocument();
    expect(screen.queryByTestId("update-button")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("tells of a new version, also to screen readers, without taking the focus", () => {
    updateIs("new");
    renderLayout();
    expect(banner()).toHaveTextContent("Version 99.0.0 is ready");
    expect(screen.getByRole("status")).toHaveTextContent("Version 99.0.0 is ready. Bats.");
    expect(document.body).toHaveFocus();
    press("Later");
    expect(closeNotice).toHaveBeenCalledOnce();
    expect(updateNow).not.toHaveBeenCalled();
  });

  it("keeps an Update button after Later, which opens the notice again at once", () => {
    updateIs("put off");
    renderLayout("/game");
    act(() => setGameMoment("play"));
    expect(banner()).not.toBeInTheDocument();
    openNotice.mockImplementationOnce(() => updateIs("new"));
    press("Update");
    expect(banner()).toBeInTheDocument();
    const updateNowButton = screen.getByRole("button", { name: "Update now" });
    expect(updateNowButton).toHaveFocus();
    fireEvent.keyDown(updateNowButton, { key: "Tab" });
    expect(banner()).toBeInTheDocument();

    closeNotice.mockImplementationOnce(() => updateIs("put off"));
    fireEvent.keyDown(updateNowButton, { key: "Escape" });
    expect(banner()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update" })).toHaveFocus();
    act(() => setGameMoment(null));
  });

  it("takes the focus only when it was asked for, not again after a decision", () => {
    updateIs("put off");
    renderLayout("/game");
    act(() => setGameMoment("decision"));
    // The notice can't show now, so nothing offers it.
    expect(screen.queryByTestId("update-button")).not.toBeInTheDocument();
    act(() => setGameMoment("play"));
    openNotice.mockImplementationOnce(() => updateIs("new"));
    press("Update");
    act(() => setGameMoment("decision"));
    act(() => setGameMoment("play"));
    expect(banner()).toBeInTheDocument();
    expect(document.body).toHaveFocus();
    act(() => setGameMoment(null));
  });

  it("updates only once the game on screen is saved", async () => {
    updateIs("new");
    renderLayout();
    const keep = vi.fn(() => false);
    const stop = keepGameWhenAsked(keep);
    press("Update now");
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't be saved");
    expect(updateNow).not.toHaveBeenCalled();
    keep.mockReturnValue(true);
    press("Update now");
    await waitFor(() => expect(updateNow).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    stop();
  });

  it("waits for a break in the game, then stays, but never covers a decision", () => {
    updateIs("new");
    renderLayout("/game");
    // The game page is still loading and has not told anything.
    expect(banner()).not.toBeInTheDocument();
    for (const moment of ["opening", "play", "decision"] as const) {
      act(() => setGameMoment(moment));
      expect(banner()).not.toBeInTheDocument();
    }
    act(() => setGameMoment("break"));
    expect(banner()).toHaveTextContent("goes on from the same pitch");
    act(() => setGameMoment("play"));
    expect(banner()).toBeInTheDocument();
    act(() => setGameMoment("decision"));
    expect(banner()).not.toBeInTheDocument();
    act(() => setGameMoment("over"));
    expect(banner()).toHaveTextContent("Your game is finished and saved");
    act(() => setGameMoment(null));
  });

  describe("on a full device", () => {
    const full = () => Promise.reject(new DOMException("", "QuotaExceededError"));
    const failToSave = async (collectionName: string) => {
      const storage = { createStorageInstance: async () => ({ bulkWrite: full }) };
      const instance = await watchWrites(storage as never).createStorageInstance({
        collectionName,
      } as never);
      await instance.bulkWrite([], "test").catch(() => undefined);
    };
    const notice = () => screen.queryByTestId("space-notice");
    afterEach(() => act(() => dismissUnsaved()));

    it("says what wasn't saved, in the place of the update banner, until dismissed", async () => {
      updateIs("new");
      renderLayout();
      await act(() => failToSave("teams"));
      expect(notice()).toHaveTextContent("Some teams, or changes to them, weren\u2019t saved.");
      expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
      // The update may be what a player wants first, so its button stays.
      press("Update");
      expect(banner()).toBeInTheDocument();
      expect(notice()).not.toBeInTheDocument();
      closeNotice.mockImplementationOnce(() => updateIs("put off"));
      press("Later");
      expect(banner()).not.toBeInTheDocument();
      updateIs("new");
      press("Dismiss space notice");
      expect(notice()).not.toBeInTheDocument();
      expect(screen.getByTestId("update-banner")).toBeInTheDocument();
    });

    it("leaves it to a game to say so, unless nothing could be opened", async () => {
      renderLayout("/game");
      await act(() => failToSave("saves"));
      expect(notice()).not.toBeInTheDocument();
      await act(async () => void (await watchOpening(full).catch(() => undefined)));
      expect(notice()).toHaveTextContent("can\u2019t be opened until there is some");
    });
  });
});
