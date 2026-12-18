import { Raycaster, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

const player = { id: "player-42", name: "Sam Taylor", color: "#244469", number: 42 };

it("keeps the inside of both short sleeves visible as the pitcher opens up", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, role: "pitcher" });
    const cloth = actor.group.getObjectByName("Uniform") as SkinnedMesh;
    const { uv } = cloth.geometry.attributes;
    for (const p of [0, 0.33, 0.58, 0.8]) {
      actor.setAnimation("pitch", p);
      actor.group.updateMatrixWorld(true);
      for (const edge of [114, 198]) {
        const band = [];
        for (let i = 0; i < uv.count; i++) {
          const x = uv.getX(i) * 512,
            y = uv.getY(i) * 512;
          if (x < 378 || x > 455 || y < edge - 22 || y > edge - 6) continue;
          band.push(cloth.getVertexPosition(i, new Vector3()).applyMatrix4(cloth.matrixWorld));
        }
        expect(band.length).toBeGreaterThan(20);
        const center = band.reduce((a, b) => a.add(b), new Vector3()).divideScalar(band.length);
        // Shoot radially through the cloth, away from the open end.
        const upperArm = actor.group.getObjectByName(
          edge === 114 ? "leftUpperArm" : "rightUpperArm",
        )!;
        const direction = new Vector3(0, 0, 1).transformDirection(upperArm.matrixWorld);
        const ray = new Raycaster(center, direction, 0.012, 0.124);
        expect(
          ray.intersectObject(cloth).length,
          "inner cuff " + edge + " at " + p,
        ).toBeGreaterThan(0);
      }
    }
  } finally {
    factory.dispose();
  }
});

it("tucks the jersey into the waistband through a knee lift, run, crouch and slide", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, role: "fielder" });
    const cloth = actor.group.getObjectByName("Uniform") as SkinnedMesh;
    const { uv, position } = cloth.geometry.attributes;
    const hem: number[] = [],
      waist: number[] = [];
    for (let i = 0; i < uv.count; i++) {
      if (uv.getY(i) * 512 < 215 && position.getY(i) < 1.11) hem.push(i);
      if (uv.getY(i) * 512 > 220 && position.getY(i) > 0.965) waist.push(i);
    }
    const front = (i: number) => Math.abs(position.getX(i)) < 0.03 && position.getZ(i) > 0.12;
    const lower = Math.min(...hem.filter(front).map((i) => position.getY(i)));
    const upper = Math.max(...waist.filter(front).map((i) => position.getY(i)));
    expect(upper - lower).toBeGreaterThan(0.008);
    expect(upper - lower).toBeLessThan(0.03);
    const edge = hem.filter((i) => position.getY(i) < lower + 0.012);
    expect(edge.length).toBeGreaterThan(24);
    for (const [action, p] of [
      ["pitch", 0.33],
      ["run", 0.13],
      ["field", 0.48],
      ["slide", 0.72],
    ] as const) {
      actor.setAnimation(action, p);
      actor.group.updateMatrixWorld(true);
      const point = (i: number) => cloth.getVertexPosition(i, new Vector3());
      const ring = waist.map(point);
      let worst = 0;
      for (const i of edge) {
        const vertex = point(i);
        worst = Math.max(worst, Math.min(...ring.map((v) => v.distanceTo(vertex))));
      }
      expect(worst, action).toBeLessThan(0.065);
    }
  } finally {
    factory.dispose();
  }
});

it("shares tension through the inseam when the thighs move apart", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, role: "catcher" });
    const cloth = actor.group.getObjectByName("Uniform") as SkinnedMesh;
    const { position, skinWeight } = cloth.geometry.attributes;
    const index = cloth.geometry.index!;
    const rest = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i),
    );
    const seam = rest.map((p) => Math.abs(p.x) < 0.115 && p.y > 0.72 && p.y < 0.946);
    for (let i = 0; i < position.count; i++) {
      if (!seam[i]) continue;
      const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
      expect(sum).toBeCloseTo(1, 5);
    }
    for (const [action, progress, style, hook] of [
      ["receive", 0.5],
      ["run", 0.1],
      ["field", 0.5],
      ["slide", 0.5],
      ["slide", 0.87, "feet-first", false],
      ["slide", 0.87, "feet-first", true],
      ["slide", 0.85, "headfirst", false],
    ] as const) {
      actor.setAnimation(
        action,
        progress,
        style && {
          slide: { style, hook, stride: 0.83, onBag: true },
        },
      );
      actor.group.updateMatrixWorld(true);
      const posed = rest.map((_, i) => cloth.getVertexPosition(i, new Vector3()));
      let stretch = 0;
      for (let i = 0; i < index.count; i++) {
        const a = index.getX(i),
          b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
        if (!seam[a] || !seam[b]) continue;
        const length = rest[a].distanceTo(rest[b]);
        if (length > 0.001) stretch = Math.max(stretch, posed[a].distanceTo(posed[b]) / length);
      }
      expect(stretch, action).toBeLessThan(3);
    }
  } finally {
    factory.dispose();
  }
});
