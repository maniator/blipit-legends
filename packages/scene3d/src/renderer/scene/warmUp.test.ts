import type { WebGLRenderer } from "three";
import { PerspectiveCamera, Scene, WebGLRenderTarget } from "three";
import { describe, expect, it } from "vitest";

import { warmUp } from "./warmUp";

const fakeRenderer = () => {
  let target: WebGLRenderTarget | null = null;
  const compiledInto: (WebGLRenderTarget | null)[] = [];
  const whileBuilding: (WebGLRenderTarget | null)[] = [];
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (next: WebGLRenderTarget | null) => (target = next),
    compileAsync: async () => {
      compiledInto.push(target);
      await Promise.resolve();
      whileBuilding.push(target);
    },
    initTexture: () => {},
  };
  return {
    renderer: renderer as unknown as WebGLRenderer,
    compiledInto,
    whileBuilding,
    current: () => target,
  };
};

describe("warmUp", () => {
  it("builds shaders for the picture play draws into, then puts the target back", async () => {
    const { renderer, compiledInto, whileBuilding, current } = fakeRenderer();
    const own = new WebGLRenderTarget(1, 1);
    renderer.setRenderTarget(own);
    const into = new WebGLRenderTarget(1, 1);
    const options = { scene: new Scene(), camera: new PerspectiveCamera() };
    await warmUp(renderer, { ...options, into, signal: new AbortController().signal });
    expect(compiledInto).toEqual([into]);
    // Anything drawn while the shaders are being built must not land in that picture.
    expect(whileBuilding).toEqual([own]);
    expect(current()).toBe(own);
  });
});
