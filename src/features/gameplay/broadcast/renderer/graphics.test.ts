import { afterEach, describe, expect, it, vi } from "vitest";

import { makeGraphics } from "./graphics";

const mocks = vi.hoisted(() => ({
  forceContextLoss: vi.fn(),
  dispose: vi.fn(),
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  getContext: vi.fn(),
}));
vi.mock("three", async (importActual) => {
  const actual = await importActual<typeof import("three")>();
  return {
    ...actual,
    WebGLRenderer: class {
      getContext = mocks.getContext;
      domElement = document.createElement("canvas");
      shadowMap = { enabled: false, type: 0 };
      debug = { checkShaderErrors: false, onShaderError: null };
      toneMapping = 0;
      outputColorSpace = "";
      toneMappingExposure = 0;
      setPixelRatio = mocks.setPixelRatio;
      setSize = mocks.setSize;
      forceContextLoss = mocks.forceContextLoss;
      dispose = mocks.dispose;
    },
  };
});

afterEach(() => vi.restoreAllMocks());

describe("graphics lifecycle", () => {
  it.each([
    { coarse: true, ratio: 0.5 },
    { coarse: false, ratio: 0.85 },
  ])(
    "limits a floating field to its actual picture on coarse=$coarse and restores the host",
    ({ coarse, ratio }) => {
      vi.spyOn(window, "matchMedia").mockReturnValue({ matches: coarse } as MediaQueryList);
      const host = document.createElement("div");
      Object.defineProperty(host, "clientWidth", { value: 394 });
      Object.defineProperty(host, "clientHeight", { value: 300 });
      const graphics = makeGraphics(host, "low");
      expect(graphics.resize(true)).toEqual({ width: 640, height: 360 });
      expect(mocks.setSize).toHaveBeenLastCalledWith(640, 360, false);
      expect(mocks.setPixelRatio).toHaveBeenLastCalledWith(ratio);
      expect(graphics.resize(false)).toEqual({ width: 394, height: 300 });
      expect(mocks.setPixelRatio).toHaveBeenLastCalledWith(0.85);
      graphics.dispose();
    },
  );

  it("starts a software rasterizer within the low budget and honors explicit overrides", () => {
    mocks.getContext.mockReturnValueOnce({
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
      getParameter: () => "ANGLE (Google, Vulkan 1.3, SwiftShader Device (Subzero))",
    });
    const host = document.createElement("div");
    Object.defineProperty(host, "clientWidth", { value: 1200 });
    const graphics = makeGraphics(host, "automatic");
    expect(graphics.preset).toBe("low");
    graphics.resize();
    expect(mocks.setPixelRatio.mock.calls.at(-1)?.[0]).toBeLessThanOrEqual(0.6);
    expect(graphics.renderer.shadowMap.enabled).toBe(false);
    expect(graphics.setQuality("high")).toBe("high");
    expect(graphics.renderer.shadowMap.enabled).toBe(true);
    graphics.dispose();
  });

  it("sizes to host, applies presets, adapts resolution, and releases GPU context", () => {
    const host = document.createElement("div");
    Object.defineProperty(host, "clientWidth", { value: 640 });
    Object.defineProperty(host, "clientHeight", { value: 400 });
    const graphics = makeGraphics(host, "automatic");
    host.append(graphics.canvas);
    expect(graphics.canvas.getAttribute("data-testid")).toBe("broadcast-canvas");
    expect(graphics.preset).toBe("medium");
    expect(graphics.renderer.shadowMap.enabled).toBe(true);
    expect(graphics.renderer.debug.checkShaderErrors).toBe(true);
    expect(graphics.renderer.debug.onShaderError).toThrow("Could not link a 3D shader");
    expect(graphics.resize()).toEqual({ width: 640, height: 400 });
    expect(mocks.setSize).toHaveBeenCalledWith(640, 400, false);
    expect(graphics.setQuality("low")).toBe("low");
    expect(graphics.renderer.shadowMap.enabled).toBe(false);
    graphics.resize();
    for (let i = 0; i < 40; i++) graphics.observe(100);
    expect(mocks.setPixelRatio.mock.calls.at(-1)?.[0]).toBeLessThan(0.85);
    graphics.dispose();
    expect(mocks.forceContextLoss).toHaveBeenCalled();
    expect(mocks.dispose).toHaveBeenCalled();
    expect(host.firstChild).toBeNull();
  });
});
