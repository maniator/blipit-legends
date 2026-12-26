import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFullscreen } from "./useFullscreen";

const define = (target: object, key: string, value: unknown) =>
  Object.defineProperty(target, key, { value, configurable: true, writable: true });

describe("useFullscreen", () => {
  let stage: HTMLDivElement;
  const setElement = (element: Element | null) => {
    define(document, "fullscreenElement", element);
    document.dispatchEvent(new Event("fullscreenchange"));
  };

  beforeEach(() => {
    stage = document.createElement("div");
    define(document, "fullscreenEnabled", true);
    define(document, "fullscreenElement", null);
    define(
      stage,
      "requestFullscreen",
      vi.fn(async () => setElement(stage)),
    );
    define(
      document,
      "exitFullscreen",
      vi.fn(async () => setElement(null)),
    );
  });
  afterEach(() => void (document.body.style.overflow = ""));

  const open = () => renderHook(() => useFullscreen({ current: stage })).result;

  it("uses the browser's fullscreen for the whole stage", async () => {
    const result = open();
    await act(async () => result.current.toggle());
    expect(result.current).toMatchObject({ active: true, fillsViewport: false });
    await act(async () => result.current.toggle());
    expect(result.current.active).toBe(false);
  });

  it("fills the viewport where elements cannot go fullscreen, as on iPhone", async () => {
    define(document, "fullscreenEnabled", false);
    const result = open();
    await act(async () => result.current.toggle());
    expect(result.current).toMatchObject({ active: true, fillsViewport: true });
    expect(document.body.style.overflow).toBe("hidden");
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(result.current.active).toBe(false);
    expect(document.body.style.overflow).toBe("");
  });

  it("falls back to filling the viewport when the request is refused", async () => {
    define(stage, "requestFullscreen", vi.fn().mockRejectedValue(new TypeError("denied")));
    const result = open();
    await act(async () => result.current.toggle());
    expect(result.current.fillsViewport).toBe(true);
    await act(async () => result.current.toggle());
    expect(result.current.active).toBe(false);
  });
});
