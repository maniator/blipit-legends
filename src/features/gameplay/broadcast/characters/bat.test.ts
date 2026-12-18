import { DataTexture, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

const player = {
  id: "player-42",
  name: "Sam Taylor",
  number: 42,
  color: "#244469",
  role: "batter",
} as const;

it("keeps a rigid contact barrel while rounding the knob and cutting a cup in the end", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const { group } = factory.createCharacter(player);
    const bat = group.getObjectByName("baseballBat") as Mesh;
    expect(bat.parent).toBe(group);
    const { position, uv } = bat.geometry.attributes;
    const radius = (i: number) => Math.hypot(position.getX(i), position.getZ(i));
    const vertices = Array.from({ length: position.count }, (_, i) => i);
    const height = (i: number) => position.getY(i);
    const length = Math.max(...vertices.map(height));
    expect(length).toBeCloseTo(0.837, 4);
    expect(Math.max(...vertices.map(radius))).toBeCloseTo(0.033, 4);
    const cup = Math.max(...vertices.filter((i) => radius(i) < 0.001).map(height));
    expect(length - cup).toBeGreaterThan(0.01);
    expect(length - cup).toBeLessThan(0.03);
    const first = vertices.find((i) => height(i) > 0.02)!;
    const last = vertices.find((i) => height(i) > 0.81)!;
    const scale = (uv.getY(last) - uv.getY(first)) / (height(last) - height(first));
    for (let i = first; i < last; i++) {
      expect(uv.getY(i) - uv.getY(first)).toBeCloseTo((height(i) - height(first)) * scale, 5);
    }
    const middle = vertices.find((i) => height(i) === cup && radius(i) < 0.001)!;
    const rim = vertices.find((i) => height(i) === length)!;
    expect(uv.getY(middle)).toBeGreaterThan(uv.getY(rim));
    expect(bat.geometry.index!.count / 3).toBeLessThan(900);
  } finally {
    factory.dispose();
  }
});

it("shares the wrapped handle and wood finish between batters until the factory is disposed", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const makeBatter = (id: string) => {
    const actor = factory.createCharacter({ ...player, id });
    const bat = actor.group.getObjectByName("baseballBat") as Mesh;
    const map = (bat.material as MeshStandardMaterial).map as DataTexture;
    return { actor, map };
  };
  try {
    const { actor, map } = makeBatter("short");
    expect(map).toBeInstanceOf(DataTexture);
    const release = vi.spyOn(map, "dispose");
    const { width, height, data } = map.image;
    if (!data) throw new Error("Bat finish has no texels");
    const sample = (v: number) =>
      Array.from({ length: width }, (_, x) =>
        Number(data[(Math.floor(v * height) * width + x) * 4]),
      );
    const grip = sample(0.18);
    const barrel = sample(0.86);
    expect(Math.min(...barrel) - Math.max(...grip)).toBeGreaterThan(50);
    expect(Math.max(...barrel) - Math.min(...barrel)).toBeGreaterThan(15);
    expect(map.generateMipmaps).toBe(true);
    actor.dispose();
    expect(makeBatter("alpha").map).toBe(map);
    expect(release).not.toHaveBeenCalled();
    factory.dispose();
    expect(release).toHaveBeenCalledOnce();
  } finally {
    factory.dispose();
  }
});
