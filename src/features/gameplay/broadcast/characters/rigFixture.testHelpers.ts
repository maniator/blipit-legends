import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Texture, TextureLoader } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { vi } from "vitest";

export async function loadExport() {
  const data = readFileSync(resolve(process.cwd(), "public/broadcast/players/v1/player.glb"));
  const bytes = new Uint8Array(data).buffer;
  return new GLTFLoader().parseAsync(bytes, "");
}

export function mockPlayerTextures() {
  const context = {
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    stroke: vi.fn(),
    strokeText: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(
    async () => new Texture(document.createElement("img")),
  );
}
