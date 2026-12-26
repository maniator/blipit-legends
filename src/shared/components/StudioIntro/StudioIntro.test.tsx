import * as React from "react";

import { theme } from "@shared/theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StudioIntro from ".";
import { BIG_CHEW_SECONDS } from "./bigChew";
import { STUDIO_INTRO_SEEN_KEY } from "./seen";
import { afterStudioIntro } from "./turn";

const { draw, sound } = vi.hoisted(() => ({
  draw: vi.fn(),
  sound: { follow: vi.fn(), pause: vi.fn(), stop: vi.fn() },
}));
vi.mock("./sound", () => ({ createIntroSound: () => sound }));
vi.mock("./bigChew", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./bigChew")>()),
  createBigChew: () => draw,
}));

const showIntro = () =>
  render(
    <ThemeProvider theme={theme}>
      <StudioIntro />
    </ThemeProvider>,
  );
const intro = () => screen.queryByTestId("studio-intro");
const pass = (ms: number) => {
  // In steps, so that what one moment sets off is in place for the next.
  for (let passed = 0; passed < ms; passed += 100) act(() => vi.advanceTimersByTime(100));
};

const setHidden = (hidden: boolean) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};

const preferReducedMotion = (reduced: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
  }));

describe("StudioIntro", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    window.history.replaceState(null, "", "/");
    preferReducedMotion(false);
    vi.clearAllMocks();
    // Set here, since test files share this prototype and some leave a showModal that opens nothing.
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.open = true;
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.history.replaceState(null, "", "/");
  });

  it("plays to the end and then leaves the app alone", () => {
    showIntro();
    expect(intro()).toHaveAttribute("open");
    pass(BIG_CHEW_SECONDS * 1000 - 300);
    expect(intro()).toBeInTheDocument();
    pass(1500);
    expect(draw).toHaveBeenLastCalledWith(BIG_CHEW_SECONDS);
    expect(intro()).toBeNull();
  });

  it("goes away on a tap", () => {
    showIntro();
    pass(200);
    fireEvent.click(screen.getByRole("button", { name: "Skip intro" }));
    draw.mockClear();
    pass(300);
    expect(intro()).toBeNull();
    expect(draw).not.toHaveBeenCalled();
  });

  it("goes away when Escape closes the dialog", () => {
    showIntro();
    fireEvent(intro()!, new Event("close"));
    expect(intro()).toBeNull();
  });

  it("plays only the first time, even if that was cut short", () => {
    const { unmount } = showIntro();
    pass(100);
    unmount();
    expect(localStorage.getItem(STUDIO_INTRO_SEEN_KEY)).toBe("1");
    showIntro();
    expect(intro()).toBeNull();
  });

  it("carries on where it was after a hold-up, but gives up in the end", () => {
    let now = 0;
    let next: FrameRequestCallback = () => undefined;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      next = callback;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    showIntro();
    act(() => next(now));
    now += 3000;
    act(() => next(now));
    expect(draw.mock.lastCall![0]).toBeCloseTo(0.1);
    pass(8000);
    expect(intro()).toBeNull();
  });

  it("waits in a background tab, and still plays once that is looked at", () => {
    let next: FrameRequestCallback = () => undefined;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      next = callback;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    setHidden(true);
    showIntro();
    pass(20_000);
    expect(intro()).toBeInTheDocument();
    expect(localStorage.getItem(STUDIO_INTRO_SEEN_KEY)).toBeNull();
    setHidden(false);
    act(() => next(0));
    expect(localStorage.getItem(STUDIO_INTRO_SEEN_KEY)).toBe("1");
    pass(8000);
    expect(intro()).toBeNull();
  });

  it("keeps its sound with the picture, and ends it with a tap", () => {
    showIntro();
    pass(1000);
    expect(sound.follow.mock.lastCall![0]).toBeCloseTo(1, 1);
    setHidden(true);
    expect(sound.pause).toHaveBeenCalled();
    expect(sound.stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button"));
    expect(sound.stop).toHaveBeenCalled();
  });

  it("makes the home screen's music wait until it is over", () => {
    const startMusic = vi.fn();
    showIntro();
    afterStudioIntro(startMusic);
    const calledOff = vi.fn();
    afterStudioIntro(calledOff)();
    expect(startMusic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button"));
    expect(startMusic).toHaveBeenCalledOnce();
    expect(calledOff).not.toHaveBeenCalled();
    const later = vi.fn();
    afterStudioIntro(later);
    expect(later).toHaveBeenCalledOnce();
  });

  it("doesn't run out of time while another tab is in front", () => {
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const { unmount } = showIntro();
    pass(1000);
    setHidden(true);
    pass(20_000);
    expect(intro()).toBeInTheDocument();
    unmount();
    sound.pause.mockClear();
    setHidden(true);
    expect(sound.pause).not.toHaveBeenCalled();
  });

  it("goes away at once when a picture can't be drawn", () => {
    draw.mockImplementationOnce(() => {
      throw new Error("out of memory");
    });
    showIntro();
    pass(500);
    expect(intro()).toBeNull();
  });

  it("never takes the game down with it", () => {
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(() => {
      throw new Error("no dialogs here");
    });
    showIntro();
    expect(intro()).toBeNull();
  });

  it("stays away from every page but the home screen", () => {
    window.history.replaceState(null, "", "/saves");
    showIntro();
    expect(intro()).toBeNull();
    expect(localStorage.getItem(STUDIO_INTRO_SEEN_KEY)).toBeNull();
  });

  it("stays away when less motion is asked for", () => {
    preferReducedMotion(true);
    showIntro();
    expect(intro()).toBeNull();
  });

  it("stays away without a canvas to draw on", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    showIntro();
    expect(intro()).toBeNull();
  });

  it.each(["getItem", "setItem"] as const)(
    "stays away when storage is blocked (%s), or it would play every time",
    (method) => {
      const blocked = () => {
        throw new Error("blocked");
      };
      vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn(), [method]: blocked });
      showIntro();
      expect(intro()).toBeNull();
      expect(draw).not.toHaveBeenCalled();
    },
  );
});
