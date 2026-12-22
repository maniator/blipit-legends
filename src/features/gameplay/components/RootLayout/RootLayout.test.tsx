import * as React from "react";

import { act, fireEvent, render, screen } from "@testing-library/react";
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

import { useServiceWorkerUpdate } from "@shared/hooks/useServiceWorkerUpdate";
import { setGameMoment } from "@shared/utils/gameMoment";

import { getDbUpgradeError } from "@storage/db";
import { dismissUnsaved, watchOpening, watchWrites } from "@storage/deviceSpace";

import RootLayout from "./index";

const mockUseUpdate = vi.mocked(useServiceWorkerUpdate);
const mockDismiss = vi.fn();
const mockReload = vi.fn();

function renderLayout(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route path="/" element={<div data-testid="child">child</div>} />
          <Route path="/game" element={<div>game</div>} />
          <Route path="/contact" element={<div data-testid="contact">contact</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("RootLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseUpdate.mockReturnValue({
      updateAvailable: false,
      dismiss: mockDismiss,
      reload: mockReload,
    });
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

  it("does not render the update banner when no update is available", () => {
    renderLayout();
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
  });

  it("renders the update banner when an update is available", () => {
    mockUseUpdate.mockReturnValue({
      updateAvailable: true,
      dismiss: mockDismiss,
      reload: mockReload,
    });
    renderLayout();
    expect(screen.getByTestId("update-banner")).toBeInTheDocument();
  });

  it("calls dismiss when the banner dismiss button is clicked", () => {
    mockUseUpdate.mockReturnValue({
      updateAvailable: true,
      dismiss: mockDismiss,
      reload: mockReload,
    });
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: /dismiss update notice/i }));
    expect(mockDismiss).toHaveBeenCalledOnce();
  });

  it("calls reload when the banner reload button is clicked", () => {
    mockUseUpdate.mockReturnValue({
      updateAvailable: true,
      dismiss: mockDismiss,
      reload: mockReload,
    });
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: /reload app/i }));
    expect(mockReload).toHaveBeenCalledOnce();
  });

  it("waits for a break in the game, then stays, but never covers a decision", () => {
    mockUseUpdate.mockReturnValue({
      updateAvailable: true,
      dismiss: mockDismiss,
      reload: mockReload,
    });
    renderLayout("/game");
    const banner = () => screen.queryByTestId("update-banner");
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
    expect(banner()).toHaveTextContent("your game is finished and saved");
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
      mockUseUpdate.mockReturnValue({
        updateAvailable: true,
        dismiss: mockDismiss,
        reload: mockReload,
      });
      renderLayout();
      await act(() => failToSave("teams"));
      expect(notice()).toHaveTextContent("Some teams, or changes to them, weren\u2019t saved.");
      expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Dismiss space notice" }));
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
