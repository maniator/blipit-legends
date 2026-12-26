import * as React from "react";

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: vi.fn(),
}));

import { useRegisterSW } from "virtual:pwa-register/react";

import { CLOSED_KEY, useServiceWorkerUpdate } from "./useServiceWorkerUpdate";

const mockUseRegisterSW = vi.mocked(useRegisterSW);

describe("useServiceWorkerUpdate", () => {
  const mockSetNeedRefresh = vi.fn();
  const mockUpdateServiceWorker = vi.fn();

  // Capture the original visibilityState descriptor before any test mutates it
  // so it can be restored in afterEach, preventing cross-test state leakage.
  let originalVisibilityStateDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalVisibilityStateDescriptor = Object.getOwnPropertyDescriptor(
      document,
      "visibilityState",
    );
    vi.clearAllMocks();
    mockUseRegisterSW.mockReturnValue({
      needRefresh: [false, mockSetNeedRefresh],
      offlineReady: [false, vi.fn()],
      updateServiceWorker: mockUpdateServiceWorker,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    if (originalVisibilityStateDescriptor) {
      Object.defineProperty(document, "visibilityState", originalVisibilityStateDescriptor);
    } else {
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
  });

  /** A registration whose workers the test installs. */
  const makeRegistration = (first: "in use" | "first visit" = "in use") => {
    const registration = Object.assign(new EventTarget(), {
      active: first === "in use" ? {} : null,
      installing: null as EventTarget | null,
      waiting: null as EventTarget | null,
      update: vi.fn().mockResolvedValue(undefined),
    });
    const install = async (sha: string) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ version: "99.0.0", sha, releases: [] })),
      );
      const worker = new EventTarget();
      registration.installing = worker;
      registration.dispatchEvent(new Event("updatefound"));
      registration.waiting = worker;
      await act(async () => {
        worker.dispatchEvent(new Event("statechange"));
        await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
      });
    };
    return { registration, install };
  };

  const start = (registration: object) => {
    const hook = renderHook(() => useServiceWorkerUpdate());
    const { onRegisteredSW } = mockUseRegisterSW.mock.calls[0][0]!;
    act(() => onRegisteredSW?.("/sw.js", registration as ServiceWorkerRegistration));
    return hook;
  };

  it("tells of a version once it waits, and still knows of it after the notice is closed", async () => {
    const { registration, install } = makeRegistration();
    const { result } = start(registration);
    expect(result.current).toMatchObject({ isWaiting: false, isNoticeOpen: false });
    await install("aaaaaaa");
    await waitFor(() => expect(result.current).toMatchObject({ isNoticeOpen: true }));
    act(() => result.current.closeNotice());
    expect(result.current).toMatchObject({ isWaiting: true, isNoticeOpen: false });
    act(() => result.current.openNotice());
    expect(result.current.isNoticeOpen).toBe(true);
  });

  it("tells once per version, also over a reload, and again of the next one", async () => {
    localStorage.setItem(CLOSED_KEY, "aaaaaaa");
    const { registration, install } = makeRegistration();
    const { result } = start(registration);
    await install("aaaaaaa");
    await waitFor(() => expect(result.current.isWaiting).toBe(true));
    expect(result.current.isNoticeOpen).toBe(false);
    await install("bbbbbbb");
    await waitFor(() => expect(result.current.isNoticeOpen).toBe(true));
  });

  it("tells of a version that was waiting before the page opened", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const { registration } = makeRegistration();
    registration.waiting = new EventTarget();
    const { result } = start(registration);
    await waitFor(() =>
      expect(result.current).toMatchObject({ isNoticeOpen: true, release: null }),
    );
  });

  it("leaves it at the button when the news can't be loaded and one was put off before", async () => {
    localStorage.setItem(CLOSED_KEY, "aaaaaaa");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { registration } = makeRegistration();
    registration.waiting = new EventTarget();
    const { result } = start(registration);
    await waitFor(() => expect(result.current.isWaiting).toBe(true));
    expect(result.current.isNoticeOpen).toBe(false);
  });

  it("says nothing on the first visit", async () => {
    const { registration, install } = makeRegistration("first visit");
    const { result } = start(registration);
    await install("aaaaaaa").catch(() => {});
    expect(fetch).not.toHaveBeenCalled();
    expect(result.current.isWaiting).toBe(false);
  });

  it("updateNow() lets the waiting version take over", () => {
    const worker = { addEventListener: vi.fn() };
    vi.stubGlobal("navigator", { serviceWorker: worker });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const { registration } = makeRegistration();
    registration.waiting = new EventTarget();
    const { result } = start(registration);
    act(() => result.current.updateNow());
    expect(worker.addEventListener).toHaveBeenCalledWith("controllerchange", expect.any(Function), {
      once: true,
    });
    expect(mockUpdateServiceWorker).toHaveBeenCalledWith(true);
  });

  it("registers a visibilitychange listener and interval on mount", () => {
    const addEventListenerSpy = vi.spyOn(document, "addEventListener");
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

    renderHook(() => useServiceWorkerUpdate());

    expect(addEventListenerSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 60 * 60 * 1000);

    addEventListenerSpy.mockRestore();
    setIntervalSpy.mockRestore();
  });

  it("removes the visibilitychange listener and clears the interval on unmount", () => {
    const removeEventListenerSpy = vi.spyOn(document, "removeEventListener");
    const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval");

    const { unmount } = renderHook(() => useServiceWorkerUpdate());
    unmount();

    expect(removeEventListenerSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(clearIntervalSpy).toHaveBeenCalled();

    removeEventListenerSpy.mockRestore();
    clearIntervalSpy.mockRestore();
  });

  it("calls registration.update() when the tab becomes visible after SW registers", () => {
    const mockRegistration = makeRegistration()
      .registration as unknown as ServiceWorkerRegistration;

    let capturedOnRegistered: ((swUrl: string, reg: ServiceWorkerRegistration) => void) | undefined;
    mockUseRegisterSW.mockImplementation((options) => {
      capturedOnRegistered = options?.onRegisteredSW;
      return {
        needRefresh: [false, mockSetNeedRefresh],
        offlineReady: [false, vi.fn()],
        updateServiceWorker: mockUpdateServiceWorker,
      };
    });

    renderHook(() => useServiceWorkerUpdate());

    // Simulate SW registration — stores it in the ref
    act(() => capturedOnRegistered?.("/sw.js", mockRegistration));

    // Simulate tab becoming visible
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));

    expect(mockRegistration.update).toHaveBeenCalled();
  });

  it("does not throw when visibilitychange fires before the SW registers", () => {
    renderHook(() => useServiceWorkerUpdate());

    // No registration set yet — ref is undefined; should be a safe no-op
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    expect(() => document.dispatchEvent(new Event("visibilitychange"))).not.toThrow();
  });
});
