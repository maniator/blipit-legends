import { Box3, Mesh, Object3D, Raycaster, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

const player = { id: "short", name: "Sam Taylor", color: "#244469", number: 42 };

function localBounds(gear: Object3D) {
  const bounds = new Box3();
  gear.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (let i = 0; i < node.geometry.attributes.position.count; i++) {
      const p = node.getVertexPosition(i, new Vector3());
      bounds.expandByPoint(gear.parent!.worldToLocal(node.localToWorld(p)));
    }
  });
  return bounds;
}

it("fits visors to a human head and protects the ear facing the pitch", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    for (const role of ["pitcher", "catcher", "umpire", "batter", "runner"] as const) {
      for (const handedness of ["L", "R"] as const) {
        const actor = factory.createCharacter({ ...player, role, handedness });
        actor.group.updateMatrixWorld(true);
        const head = actor.group.getObjectByName("head")!;
        const hat = head.getObjectByName(
          role === "umpire" || role === "pitcher" ? "cap" : "battingHelmet",
        )!;
        const box = localBounds(hat);
        expect(box.max.x - box.min.x).toBeLessThan(0.21);
        expect(box.min.z).toBeLessThan(-0.1);
        expect(box.max.y).toBeGreaterThan(0.16);
        if (role === "catcher" || role === "umpire") {
          const cage = head.getObjectByName("faceGuard")!;
          const ray = new Raycaster();
          ray.ray.direction.set(0, 0, 1).transformDirection(head.matrixWorld);
          for (const x of [-0.032, 0.032]) {
            ray.ray.origin.copy(head.localToWorld(new Vector3(x, 0.04, 0.1)));
            expect(ray.intersectObject(cage)).toHaveLength(0);
            ray.ray.origin.copy(head.localToWorld(new Vector3(x, 0.012, 0.1)));
            expect(ray.intersectObject(cage).length).toBeGreaterThan(0);
          }
        }
        if (role === "batter" || role === "runner") {
          const ray = new Raycaster();
          for (const side of [-1, 1]) {
            ray.ray.origin.copy(head.localToWorld(new Vector3(side * 0.15, 0.02, 0.035)));
            ray.ray.direction.set(-side, 0, 0).transformDirection(head.matrixWorld);
            ray.far = 0.11;
            const covered = ray.intersectObject(hat).length > 0;
            expect(covered).toBe(side === (handedness === "L" ? -1 : 1));
          }
        }
      }
    }
  } finally {
    factory.dispose();
  }
});

it("keeps the catcher's chest guard over the jersey on the crouch and return throw", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, role: "catcher" });
    const uniform = actor.group.getObjectByName("Uniform") as SkinnedMesh;
    const guard = actor.group.getObjectByName("chestProtector") as SkinnedMesh;
    const frame = actor.group.getObjectByName("upperChest")!;
    expect(guard.skeleton).toBe(uniform.skeleton);
    const release = vi.spyOn(uniform.skeleton, "dispose");
    const inverse =
      uniform.skeleton.boneInverses[uniform.skeleton.bones.findIndex((b) => b === frame)];
    const ray = new Raycaster();
    const point = new Vector3();
    const posed = new Mesh(guard.geometry.clone(), guard.material);
    const vertices = posed.geometry.attributes.position;
    for (const p of [0, 0.35, 0.58, 0.76, 1]) {
      actor.setAnimation(p === 0 ? "receive" : "throw", p);
      actor.group.updateMatrixWorld(true);
      ray.ray.direction.set(0, 0, 1).transformDirection(frame.matrixWorld);
      // Skin once per vertex rather than once per triangle on every ray.
      for (let j = 0; j < vertices.count; j++) {
        guard.getVertexPosition(j, point).applyMatrix4(guard.matrixWorld);
        vertices.setXYZ(j, point.x, point.y, point.z);
      }
      posed.geometry.computeBoundingSphere();
      let checked = 0;
      for (let i = 0; i < uniform.geometry.attributes.position.count; i++) {
        // Select the same jersey vertices in the bind pose on each sample.
        // The shoulders turn away from the waist during the return throw.
        point.fromBufferAttribute(uniform.geometry.attributes.position, i).applyMatrix4(inverse);
        if (Math.abs(point.x) > 0.11 || point.y < -0.16 || point.y > 0.09 || point.z < 0.12)
          continue;
        checked++;
        ray.ray.origin.copy(uniform.localToWorld(uniform.getVertexPosition(i, point)));
        const hit = ray.intersectObject(posed)[0];
        expect(hit?.distance, "guard at " + p).toBeGreaterThan(0.001);
        expect(hit.distance).toBeLessThan(0.058);
      }
      expect(checked).toBeGreaterThan(200);
    }
    posed.geometry.dispose();
    actor.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  } finally {
    factory.dispose();
  }
});
