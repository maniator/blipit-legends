import { Mesh, Object3D, Raycaster, SkinnedMesh, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Check actual skin and leather, including the posed triangles between vertices.
function pocket(glove: Object3D) {
  const center = glove.localToWorld(new Vector3(0, 0.105, 0.083));
  const triangle = new Triangle();
  const point = new Vector3();
  let gap = Infinity;
  let lip = 0;
  let triangles = 0;
  glove.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const index = mesh.geometry.index!;
    triangles += index.count / 3;
    const vertices = Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => {
      const vertex = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
      lip = Math.max(lip, glove.worldToLocal(point.copy(vertex)).z);
      return vertex;
    });
    for (let i = 0; i < index.count; i += 3) {
      triangle.set(
        vertices[index.getX(i)],
        vertices[index.getX(i + 1)],
        vertices[index.getX(i + 2)],
      );
      gap = Math.min(gap, triangle.closestPointToPoint(center, point).distanceTo(center));
    }
  });
  return { gap, lip, triangles };
}

function exposedFingers(skin: SkinnedMesh, glove: Object3D) {
  const side = glove.parent!.name.replace("Hand", "");
  const ray = new Raycaster();
  ray.ray.direction.set(0, 0, 1).transformDirection(glove.matrixWorld);
  const furthest = new Map<string, Vector3>();
  const thumb: Vector3[] = [];
  for (let i = 0; i < skin.geometry.attributes.position.count; i++) {
    const bone = skin.skeleton.bones[skin.geometry.attributes.skinIndex.getX(i)];
    if (!bone.name.startsWith(side + "Finger")) continue;
    const point = glove.worldToLocal(skin.localToWorld(skin.getVertexPosition(i, new Vector3())));
    // The thumb curves around the rim. Include intermediate samples
    // where the pad drops away from its furthest point.
    if (bone.name.endsWith("Finger1_2") && i % 7 === 0) thumb.push(point);
    const front = furthest.get(bone.name);
    if (!front || point.z > front.z) furthest.set(bone.name, point);
  }
  expect(furthest.size).toBe(10);
  const samples = [...furthest, ...thumb.map((point) => ["thumb", point] as const)];
  return samples
    .filter(([, point]) => {
      ray.ray.origin.copy(glove.localToWorld(point));
      return !ray.intersectObject(glove).length;
    })
    .map(([name]) => name);
}

it.each(["L", "R"] as const)(
  "encloses %s throwers' fingers and closes around the ball without moving the socket",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const role of ["catcher", "fielder", "pitcher"] as const) {
        const actor = factory.createCharacter({
          id: role,
          role,
          name: "Sam Taylor",
          number: 42,
          color: "#193e86",
          handedness,
        });
        const glove = actor.group.getObjectByName("fieldingGlove")!;
        const skin = actor.group.getObjectByName("Skin") as SkinnedMesh;
        const sample = (squeeze: number) => {
          actor.setAnimation("receive", 0.4, { glove: [0, 1.02, 0.47], holding: "glove", squeeze });
          actor.group.updateMatrixWorld(true);
          expect(exposedFingers(skin, glove)).toEqual([]);
          const shape = pocket(glove);
          expect(shape.triangles).toBeLessThan(3500);
          expect(shape.gap).toBeGreaterThanOrEqual(0.0368);
          expect(shape.gap).toBeLessThan(0.045);
          const ball = actor.ballPosition?.();
          expect(ball).toBeDefined();
          return { ...shape, ball };
        };
        const open = sample(0);
        const half = sample(0.5);
        const closed = sample(1);
        expect(closed.lip).toBeGreaterThan(open.lip + 0.03);
        expect(half.lip).toBeGreaterThan(open.lip);
        expect(half.lip).toBeLessThan(closed.lip);
        expect(closed.ball).toEqual(open.ball);
        expect(sample(0)).toEqual(open);
      }
    } finally {
      factory.dispose();
    }
  },
);
