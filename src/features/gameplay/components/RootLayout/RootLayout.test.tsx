import * as React from "react";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
import { holdUpdateNotice } from "@shared/utils/updateNotice";

import { getDbUpgradeError } from "@storage/db";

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

  it("waits for a break in the game, and then stays", () => {
    mockUseUpdate.mockReturnValue({
      updateAvailable: true,
      dismiss: mockDismiss,
      reload: mockReload,
    });
    const release = holdUpdateNotice();
    renderLayout("/game");
    expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
    act(release);
    expect(screen.getByTestId("update-banner")).toHaveTextContent("goes on from the same pitch");
    let releaseNext = () => {};
    act(() => {
      releaseNext = holdUpdateNotice();
    });
    expect(screen.getByTestId("update-banner")).toBeInTheDocument();
    act(releaseNext);
  });
});
