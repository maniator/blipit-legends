import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Bone, Mesh, SkinnedMesh, Texture, TextureLoader } from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import type { CharacterOptions } from "./types";

const options: CharacterOptions = {
  id: "player-42",
  name: "Sam Taylor",
  number: 42,
  color: "#193e86",
  role: "batter",
};

async function loadExport() {
  const data = readFileSync(resolve(process.cwd(), "public/broadcast/players/v1/player.glb"));
  const bytes = new Uint8Array(data).buffer;
  return new GLTFLoader().parseAsync(bytes, "");
}

beforeEach(() => {
  const context = {
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(
    async () => new Texture(document.createElement("img")),
  );
});

afterEach(() => vi.restoreAllMocks());

describe("player asset factory", () => {
  it("instantiates the actual articulated mesh with unique skeletons, uniform texture, and equipment", async () => {
    const gltf = await loadExport();
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(gltf);
    const factory = await loadCharacterFactory();
    const batter = factory.createCharacter(options);
    const second = factory.createCharacter({ ...options, handedness: "L", role: "batter" });
    const pitcher = factory.createCharacter({ ...options, role: "pitcher" });
    const catcher = factory.createCharacter({ ...options, role: "catcher" });
    const umpire = factory.createCharacter({ ...options, role: "umpire" });
    const outfielder = factory.createCharacter({ ...options, role: "fielder" });
    const runner = factory.createCharacter({ ...options, role: "runner" });
    const skin = batter.group.getObjectByName("Skin") as SkinnedMesh;
    const secondSkin = second.group.getObjectByName("Skin") as SkinnedMesh;
    expect(skin.isSkinnedMesh).toBe(true);
    expect(skin.geometry.getAttribute("position").count).toBeGreaterThan(1000);
    expect(skin.skeleton).not.toBe(secondSkin.skeleton);
    expect(skin.geometry).toBe(secondSkin.geometry);
    expect(skin.morphTargetInfluences).toEqual(secondSkin.morphTargetInfluences);
    expect(batter.group.getObjectByName("baseballBat")).toBeInstanceOf(Mesh);
    const arm = batter.group.getObjectByName("rightUpperArm") as Bone;
    const original = arm.quaternion.clone();
    batter.setAnimation("swing", 0.55);
    second.setAnimation("swing", 0.55);
    expect(arm.quaternion.equals(original)).toBe(false);
    expect(
      arm.quaternion.equals((second.group.getObjectByName("rightUpperArm") as Bone).quaternion),
    ).toBe(false);
    batter.setAnimation("run", 0.5);
    expect(batter.group.getObjectByName("baseballBat")?.visible).toBe(false);
    batter.setAnimation("idle", 0);
    expect(batter.group.getObjectByName("baseballBat")?.visible).toBe(true);
    pitcher.setAnimation("pitch", 0.58);
    catcher.setAnimation("receive", 0.6);
    umpire.setAnimation("call", 0.5);
    outfielder.setAnimation("jump", 0.5);
    runner.setAnimation("run", 0.6);
    runner.setAnimation("run", Number.NaN);
    expect(outfielder.group.children.length).toBeGreaterThan(0);
    const dispose = vi.spyOn(skin.geometry, "dispose");
    const skeletonDispose = vi.spyOn(skin.skeleton, "dispose");
    batter.dispose();
    batter.dispose();
    batter.setAnimation("idle", 0);
    expect(skeletonDispose).toHaveBeenCalled();
    expect(dispose).not.toHaveBeenCalled();
    factory.dispose();
    factory.dispose();
    expect(dispose).toHaveBeenCalled();
    expect(() => factory.createCharacter(options)).toThrow("disposed");
  });

  it("cleans already loaded assets when another asset fails", async () => {
    const gltf = await loadExport();
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(gltf);
    const texture = new Texture(document.createElement("img"));
    const textureDispose = vi.spyOn(texture, "dispose");
    const mesh = gltf.scene.getObjectByName("Skin") as Mesh;
    const geometryDispose = vi.spyOn(mesh.geometry, "dispose");
    vi.mocked(TextureLoader.prototype.loadAsync)
      .mockResolvedValue(texture)
      .mockRejectedValueOnce(new Error("Missing texture"));
    await expect(loadCharacterFactory()).rejects.toThrow("local baseball player assets");
    expect(textureDispose).toHaveBeenCalled();
    expect(geometryDispose).toHaveBeenCalled();
  });

  it("rejects a GLB with missing rig parts and disposes its loaded maps", async () => {
    const gltf = await loadExport();
    gltf.scene.getObjectByName("Uniform")?.removeFromParent();
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(gltf);
    const texture = new Texture(document.createElement("img"));
    const dispose = vi.spyOn(texture, "dispose");
    vi.mocked(TextureLoader.prototype.loadAsync).mockResolvedValue(texture);
    await expect(loadCharacterFactory()).rejects.toThrow("rig is incomplete");
    expect(dispose).toHaveBeenCalled();
  });

  it("rejects a malformed loader result rather than constructing a partial player", async () => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(new Texture() as unknown as GLTF);
    await expect(loadCharacterFactory()).rejects.toThrow("Unexpected player asset format");
  });
});
