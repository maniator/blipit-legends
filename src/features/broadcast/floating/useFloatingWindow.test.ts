import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FloatingInfo } from "./drawFloatingFrame";
import * as frame from "./drawFloatingFrame";
import { useFloatingWindow } from "./useFloatingWindow";

const ANDROID = "Mozilla/5.0 (Linux; Android 16) Chrome/143.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 Safari/537.36";

type Shape = { width: number; height: number };

const context = { setTransform: vi.fn(), drawImage: vi.fn() };
const pipWindow: Shape = { width: 0, height: 0 };
let video: Shape;

const page = (width: number, height: number) =>
  Object.assign(document.createElement("canvas"), { width, height });

const openOn = async (userAgent: string) => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  const host = { current: document.createElement("section") };
  const options = { host, info: {} as FloatingInfo, onPausedChange: vi.fn() };
  const { result } = renderHook(() => useFloatingWindow(options));
  await act(async () => result.current.toggle());
  expect(result.current.active).toBe(true);
  return result.current;
};

/** How much wider than life things look, once the browser has fitted the video to the window. */
const distortion = (stretched: boolean): number => {
  const [, , , cropWidth, cropHeight, , , width, height] = context.drawImage.mock.lastCall!;
  const [scaleX, , , scaleY] = context.setTransform.mock.lastCall!;
  const across = (width / cropWidth) * scaleX * (stretched ? pipWindow.width / video.width : 1);
  const down = (height / cropHeight) * scaleY * (stretched ? pipWindow.height / video.height : 1);
  return across / down;
};

beforeEach(() => {
  vi.spyOn(frame, "drawFloatingGraphics").mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  Object.assign(HTMLCanvasElement.prototype, {
    captureStream(this: HTMLCanvasElement) {
      video = { width: this.width, height: this.height };
      return Object.assign(new MediaStream(), { getTracks: () => [] });
    },
  });
  Object.assign(HTMLVideoElement.prototype, {
    play: async () => {},
    requestPictureInPicture: async () => pipWindow,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  Reflect.deleteProperty(HTMLCanvasElement.prototype, "captureStream");
  Reflect.deleteProperty(HTMLVideoElement.prototype, "requestPictureInPicture");
  Reflect.deleteProperty(HTMLVideoElement.prototype, "play");
});

describe("useFloatingWindow", () => {
  it.each([
    ["upright phone", 412, 915],
    ["sideways phone", 915, 388],
    ["upright tablet", 820, 820],
    ["desktop", 1280, 720],
  ])("asks for a widescreen window from a page shaped like: %s", async (_, width, height) => {
    Object.assign(pipWindow, { width: 640, height: 360 });
    const floating = await openOn(ANDROID);
    floating.paint(page(width, height));
    expect(video.width / video.height).toBeCloseTo(16 / 9);
    expect(distortion(true)).toBeCloseTo(1);
  });

  it.each([
    ["square", 470, 470],
    ["upright", 300, 500],
    ["very wide", 700, 300],
  ])("keeps people in proportion when Android makes the window %s", async (_, width, height) => {
    Object.assign(pipWindow, { width, height });
    const floating = await openOn(ANDROID);
    floating.paint(page(1280, 720));
    expect(distortion(true)).toBeCloseTo(1);
    expect(floating.size()!.width / floating.size()!.height).toBeCloseTo(width / height);
  });

  it("follows the window when its shape changes", async () => {
    Object.assign(pipWindow, { width: 640, height: 360 });
    const floating = await openOn(ANDROID);
    Object.assign(pipWindow, { width: 470, height: 470 });
    floating.paint(page(1280, 720));
    expect(distortion(true)).toBeCloseTo(1);
  });

  it("falls back to widescreen while Android has not said how big the window is", async () => {
    Object.assign(pipWindow, { width: 0, height: 0 });
    const floating = await openOn(ANDROID);
    expect(floating.size()).toEqual(frame.FLOATING_SIZE);
  });

  it("leaves the picture alone where the browser keeps the video's shape", async () => {
    Object.assign(pipWindow, { width: 470, height: 470 });
    const floating = await openOn(WINDOWS);
    floating.paint(page(1280, 720));
    expect(distortion(false)).toBeCloseTo(1);
    expect(floating.size()).toEqual(frame.FLOATING_SIZE);
  });
});
