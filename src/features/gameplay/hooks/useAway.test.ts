import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AWAY_AFTER_MS, useAway } from "./useAway";

const set = (property: "hidden" | "pictureInPictureElement", value: unknown) =>
  Object.defineProperty(document, property, { configurable: true, get: () => value });
const tell = (event: string, target: EventTarget = document) =>
  act(() => void target.dispatchEvent(new Event(event, { bubbles: true })));

const wait = (ms = AWAY_AFTER_MS) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, "hidden");
  Reflect.deleteProperty(document, "pictureInPictureElement");
  document.body.replaceChildren();
});

describe("useAway", () => {
  it("is away only while the page is hidden", () => {
    const { result } = renderHook(useAway);
    expect(result.current).toBe(false);
    set("hidden", true);
    tell("visibilitychange");
    wait();
    expect(result.current).toBe(true);
    set("hidden", false);
    tell("visibilitychange");
    expect(result.current).toBe(false);
  });

  it("is not away while Picture-in-Picture shows the game, until that is closed", () => {
    const video = document.body.appendChild(document.createElement("video"));
    const { result } = renderHook(useAway);
    set("pictureInPictureElement", video);
    tell("enterpictureinpicture", video);
    set("hidden", true);
    tell("visibilitychange");
    wait(60_000);
    expect(result.current).toBe(false);
    set("pictureInPictureElement", null);
    tell("leavepictureinpicture", video);
    wait();
    expect(result.current).toBe(true);
  });

  it("never stops when the browser opens Picture-in-Picture just after the page is left", () => {
    const video = document.body.appendChild(document.createElement("video"));
    const { result } = renderHook(useAway);
    set("hidden", true);
    tell("visibilitychange");
    wait(AWAY_AFTER_MS - 1);
    expect(result.current).toBe(false);
    set("pictureInPictureElement", video);
    tell("enterpictureinpicture", video);
    wait(60_000);
    expect(result.current).toBe(false);
  });

  it("starts counting again after every return", () => {
    const { result } = renderHook(useAway);
    for (const hidden of [true, false, true]) {
      set("hidden", hidden);
      tell("visibilitychange");
      wait(hidden ? AWAY_AFTER_MS - 1 : AWAY_AFTER_MS);
      expect(result.current).toBe(false);
    }
  });
});
