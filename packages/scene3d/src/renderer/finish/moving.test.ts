import type { WebGLRenderer } from "three";
import { MeshStandardMaterial, NoBlending } from "three";
import { describe, expect, it } from "vitest";

import { movesByItself } from "./moving";

const drawnInto = (material: MeshStandardMaterial, target: object | null): number => {
  const renderer = { getRenderTarget: () => target } as unknown as WebGLRenderer;
  const draw = material.onBeforeRender as (renderer: WebGLRenderer) => void;
  draw(renderer);
  return material.opacity;
};

describe("movesByItself", () => {
  it("leaves a mark in the picture that is still to be finished", () => {
    const material = movesByItself(new MeshStandardMaterial());
    expect(material.blending).toBe(NoBlending);
    expect(drawnInto(material, {})).toBe(0);
  });

  it("stays solid when drawn straight to the page, where the mark would show black", () => {
    const material = movesByItself(new MeshStandardMaterial());
    drawnInto(material, {});
    expect(drawnInto(material, null)).toBe(1);
  });
});
