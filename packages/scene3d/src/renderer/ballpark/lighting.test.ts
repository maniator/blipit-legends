import type { DirectionalLight, HemisphereLight, WebGLRenderer } from "three";
import { Mesh, Scene } from "three";
import { describe, expect, it } from "vitest";

import { createLighting } from "./lighting";
import { ATMOSPHERES } from "./sky";

const lightsAt = (time: keyof typeof ATMOSPHERES) => {
  const renderer = {
    domElement: document.createElement("canvas"),
    shadowMap: {},
  } as unknown as WebGLRenderer;
  const { group } = createLighting(new Scene(), renderer, "high", ATMOSPHERES[time], new Mesh());
  return group.children;
};

describe.each(["day", "sunset", "night"] as const)("light at %s", (time) => {
  /** Reported by the game review: a runner's eyes vanished under the brim of the helmet. */
  it("reaches faces from the ground, which a brim does not block", () => {
    const fromBelow = lightsAt(time).filter(
      (light) =>
        "isHemisphereLight" in light &&
        (light as HemisphereLight).color.getHex() === 0 &&
        (light as HemisphereLight).intensity >= 1,
    );
    expect(fromBelow).toHaveLength(1);
  });

  /** Reported by the game review: soft shadow edges came apart into dots. */
  it("keeps shadow edges narrow enough for their few samples", () => {
    const sun = lightsAt(time).find((light) => light.castShadow) as DirectionalLight;
    expect(sun.shadow.radius).toBeLessThanOrEqual(2);
  });
});
