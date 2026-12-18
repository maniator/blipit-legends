import type { TextureLoader } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

async function read(url: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const response = await fetch(url, { signal });
  signal.throwIfAborted();
  if (!response.ok) throw new Error(`Could not fetch ${url} (${response.status})`);
  return response;
}

/** Three's FileLoader shares in-flight URLs across consumers. Keep cancelable
 * requests local to one renderer so an immediate retry gets a fresh promise.
 * Our GLBs are self-contained, with no external buffers to resolve. */
export async function loadModel(url: string, signal?: AbortSignal) {
  const loader = new GLTFLoader();
  if (!signal) return loader.loadAsync(url);
  const bytes = await (await read(url, signal)).arrayBuffer();
  signal.throwIfAborted();
  return loader.parseAsync(bytes, "");
}

export async function loadTextureMap(loader: TextureLoader, url: string, signal?: AbortSignal) {
  if (!signal) return loader.loadAsync(url);
  const blob = await (await read(url, signal)).blob();
  signal.throwIfAborted();
  // Keep the browser's usual image decoder and texture orientation. A decoder
  // already running on cancellation may finish, so owners dispose late maps.
  const source = URL.createObjectURL(blob);
  try {
    return await loader.loadAsync(source);
  } finally {
    URL.revokeObjectURL(source);
  }
}
