import type { Camera, Object3D, Scene, WebGLRenderer } from "three";
import { Material, Texture } from "three";

/** Longest stretch of work before the page gets a turn to respond. */
const SLICE_MS = 24;

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const texturesOf = (root: Object3D): Set<Texture> => {
  const found = new Set<Texture>();
  root.traverse((object) => {
    const { material } = object as Object3D & { material?: Material | Material[] };
    for (const one of material ? [material].flat() : [])
      for (const value of Object.values(one)) if (value instanceof Texture) found.add(value);
  });
  return found;
};

/**
 * Builds shaders and uploads textures while the loading bar is still up, in slices, so the
 * first picture does not freeze the page.
 */
export const warmUp = async (
  renderer: WebGLRenderer,
  { scene, camera, signal }: { scene: Scene; camera: Camera; signal: AbortSignal },
): Promise<void> => {
  await renderer.compileAsync(scene, camera);
  let since = performance.now();
  for (const texture of texturesOf(scene)) {
    signal.throwIfAborted();
    if (texture.image) renderer.initTexture(texture);
    if (performance.now() - since < SLICE_MS) continue;
    await nextTask();
    since = performance.now();
  }
};
