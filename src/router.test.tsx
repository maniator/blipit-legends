import * as React from "react";

import { theme } from "@shared/theme";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ThemeProvider } from "styled-components";
import { describe, expect, it, vi } from "vitest";

const savesPageSuspension = vi.hoisted(() => new Promise<never>(() => {}));

vi.mock("@feat/saves/pages/SavesPage", () => ({
  default: function SuspendedSavesPage(): never {
    throw savesPageSuspension;
  },
}));

// The suspended Saves route must not start a real IndexedDB lookup that outlives this test.
vi.mock("@feat/gameplay/utils/gameToResume", () => ({
  hasGameToResume: vi.fn().mockResolvedValue(false),
}));

vi.mock("@shared/hooks/useSeedDemoTeams", () => ({
  useSeedDemoTeams: vi.fn(),
}));

vi.mock("@shared/hooks/useServiceWorkerUpdate", () => ({
  useServiceWorkerUpdate: () => ({
    updateAvailable: false,
    dismiss: vi.fn(),
    reload: vi.fn(),
  }),
}));

const resetStaleInProgressGames = vi.hoisted(() => vi.fn());
vi.mock("@feat/league/sim/resetStaleGames", () => ({ resetStaleInProgressGames }));
vi.mock("@feat/leagues/pages/SeasonHomePage", () => ({ default: () => <p>Season home</p> }));
vi.mock("@feat/leagues/pages/SeasonSchedulePage", () => ({ default: () => <p>Schedule</p> }));

const { router } = await import("./router");

function renderWithTheme(ui: React.ReactNode) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

/**
 * Smoke test for the app router — verifies the router is created and
 * has the expected top-level route structure.
 *
 * We intentionally keep this test minimal: `createBrowserRouter` is a
 * React Router internal and does not need deep behavioural testing here.
 * Navigation behaviour is covered by the E2E routing spec.
 */
describe("router", () => {
  it("is defined and is an object", () => {
    expect(router).toBeDefined();
    expect(typeof router).toBe("object");
  });

  it("has routes array", () => {
    // The router object exposes its internal route tree via `routes`
    expect(Array.isArray(router.routes)).toBe(true);
    expect(router.routes.length).toBeGreaterThan(0);
  });

  it("provides a visible fallback for lazy page routes", async () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ["/saves"],
    });

    renderWithTheme(<RouterProvider router={memoryRouter} />);

    await waitFor(() => {
      expect(screen.getByTestId("app-loading-fallback")).toHaveTextContent("Loading page…");
    });
  });

  it.each([
    ["/leagues/s_1", "Season home"],
    ["/leagues/s_1/schedule", "Schedule"],
  ])("frees games stuck in progress when %s is opened directly", async (address, page) => {
    resetStaleInProgressGames.mockClear();
    resetStaleInProgressGames.mockRejectedValueOnce(new Error("db down"));
    const memoryRouter = createMemoryRouter(router.routes, { initialEntries: [address] });

    renderWithTheme(<RouterProvider router={memoryRouter} />);

    expect(await screen.findByText(page)).toBeInTheDocument();
    expect(resetStaleInProgressGames).toHaveBeenCalledOnce();
  });
});
