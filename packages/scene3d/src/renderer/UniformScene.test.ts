import { DirectionalLight } from "three";
import { describe, expect, it } from "vitest";

import { UniformScene } from "./UniformScene";

describe("uniform preview lighting", () => {
  it("offsets self-shadows without moving them far from the player", () => {
    const preview: UniformScene = Reflect.construct(UniformScene, [{ shadowMap: {} }, {}]);
    const sun = preview["scene"].children.find((child) => child instanceof DirectionalLight);

    expect(sun).toBeInstanceOf(DirectionalLight);
    if (!(sun instanceof DirectionalLight)) throw new Error("Uniform preview has no sun");
    expect(sun.castShadow).toBe(true);
    expect(sun.shadow.bias).toBeLessThan(0);
    expect(sun.shadow.normalBias).toBeGreaterThan(0);
    expect(sun.shadow.normalBias).toBeLessThan(
      (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x,
    );
  });
});
