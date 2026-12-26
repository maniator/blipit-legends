import * as React from "react";

import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useReturnToSpot } from "./useReturnToSpot";

const ROW_HEIGHT = 40;

/** Where the row is on the screen before anything scrolls. */
let rowTop = 0;
let rememberSpot: (elementId: string) => void;

const List: React.FunctionComponent<{ shownItems: number }> = ({ shownItems }) => {
  const spot = useReturnToSpot(shownItems);
  React.useEffect(() => {
    rememberSpot = spot.rememberSpot;
  });
  return <div ref={spot.pageRef}>{shownItems > 0 && <p id="row">Row</p>}</div>;
};

const ShownItems = React.createContext(1);
const ListPage = () => <List shownItems={React.useContext(ShownItems)} />;

const openList = () => {
  const router = createMemoryRouter([
    { path: "/", element: <ListPage /> },
    { path: "/details", element: null },
  ]);
  const withItems = (count: number) => (
    <ShownItems.Provider value={count}>
      <RouterProvider router={router} />
    </ShownItems.Provider>
  );
  const { rerender } = render(withItems(1));
  return { router, showItems: (count: number) => rerender(withItems(count)) };
};

describe("useReturnToSpot", () => {
  const scrollWindow = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    scrollWindow.mockClear();
    vi.stubGlobal("scrollBy", scrollWindow);
    vi.stubGlobal("innerHeight", 800);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ top: rowTop, height: ROW_HEIGHT }) as DOMRect,
    );
  });

  afterEach(() => {
    document.documentElement.style.removeProperty("--header-height");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const openDetailsFrom = async (top: number) => {
    const page = openList();
    rowTop = top;
    act(() => rememberSpot("row"));
    await act(() => page.router.navigate("/details"));
    return page;
  };

  it("puts what was tapped back where it was, once", async () => {
    const { router } = await openDetailsFrom(300);
    rowTop = 1500;
    await act(() => router.navigate(-1));
    expect(scrollWindow).toHaveBeenLastCalledWith(0, 1200);
    expect(sessionStorage).toHaveLength(0);
  });

  it("waits for a list that is still loading", async () => {
    const { router, showItems } = await openDetailsFrom(300);
    rowTop = 1500;
    showItems(0);
    await act(() => router.navigate(-1));
    expect(scrollWindow).not.toHaveBeenCalled();
    showItems(5);
    expect(scrollWindow).toHaveBeenCalledWith(0, 1200);
  });

  it("brings a remembered row below the persistent header after rotating", async () => {
    const { router } = await openDetailsFrom(48);
    document.documentElement.style.setProperty("--header-height", "76px");
    rowTop = 1500;
    await act(() => router.navigate(-1));
    expect(scrollWindow).toHaveBeenLastCalledWith(0, 1424);
  });

  it("keeps it above the bottom bar when the phone was turned meanwhile", async () => {
    const { router } = await openDetailsFrom(700);
    rowTop = 1500;
    vi.stubGlobal("innerHeight", 360);
    await act(() => router.navigate(-1));
    const [, distance] = scrollWindow.mock.lastCall!;
    const topAfter = rowTop - distance;
    expect(topAfter).toBeGreaterThanOrEqual(0);
    expect(topAfter + ROW_HEIGHT).toBeLessThan(360);
  });

  it("leaves a new visit at the top", async () => {
    const { router } = await openDetailsFrom(300);
    await act(() => router.navigate("/"));
    expect(scrollWindow).not.toHaveBeenCalled();
  });
});
