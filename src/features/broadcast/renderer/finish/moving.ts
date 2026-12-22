import type { Material } from "three";
import { NoBlending } from "three";

/**
 * Marks something that moves by itself, such as a player or the ball. When the camera swings to
 * follow it, the park behind streaks but the marked thing stays sharp. The mark travels in the
 * picture's alpha, which a solid material otherwise leaves at one.
 * Not for materials that cut themselves out by alpha (alphaTest, alphaHash): they would vanish.
 */
export const movesByItself = <T extends Material>(material: T): T => {
  material.blending = NoBlending;
  // Drawn straight to the page, the same alpha would cut a hole in the canvas.
  material.onBeforeRender = (renderer) => {
    material.opacity = renderer.getRenderTarget() ? 0 : 1;
  };
  return material;
};
