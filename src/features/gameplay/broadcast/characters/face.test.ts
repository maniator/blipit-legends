import { Line3, Mesh, MeshStandardMaterial, Raycaster, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CONTACT } from "../model/battery";
import { appearanceForId } from "./appearance";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";
import type { CharacterActor } from "./types";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

const player = { id: "player-42", name: "Sam Taylor", color: "#244469", number: 42 };

function checkLids(actor: CharacterActor, closed: boolean) {
  actor.group.updateMatrixWorld(true);
  const head = actor.group.getObjectByName("head")!;
  const eyes = actor.group.getObjectByName("Eyes")!;
  const skin = actor.group.getObjectByName("Skin")!;
  const ray = new Raycaster();
  ray.ray.direction.set(0, 0, -1).transformDirection(head.matrixWorld);
  for (const x of [-0.037, -0.03, -0.023, 0.023, 0.03, 0.037]) {
    ray.ray.origin.copy(head.localToWorld(new Vector3(x, 0.036, 0.14)));
    const eye = ray.intersectObject(eyes)[0];
    expect(eye).toBeDefined();
    const lid = ray.intersectObject(skin)[0];
    expect(!!lid && lid.distance < eye.distance, "lid at " + x).toBe(closed);
  }
}

it("closes both eyelids around the eyeballs and reopens on seek without changing identity", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, role: "pitcher" });
    const other = factory.createCharacter({ ...player, role: "runner" });
    const skin = actor.group.getObjectByName("Skin") as SkinnedMesh;
    const second = other.group.getObjectByName("Skin") as SkinnedMesh;
    const { blinkPhase, nose, jaw } = appearanceForId(player.id);
    checkLids(actor, false);
    actor.setAnimation("idle", blinkPhase);
    checkLids(actor, true);
    expect(skin.geometry).toBe(second.geometry);
    expect((skin.material as MeshStandardMaterial).vertexColors).toBe(true);
    expect(skin.morphTargetDictionary).toMatchObject({ NoseWidth: 0, JawShape: 1 });
    expect(skin.morphTargetInfluences!.slice(0, 2)).toEqual([nose, jaw]);
    expect(second.morphTargetInfluences).not.toEqual(skin.morphTargetInfluences);
    const closed = [...skin.morphTargetInfluences!];
    actor.setAnimation("pitch", 0.58);
    checkLids(actor, false);
    actor.setAnimation("idle", blinkPhase);
    expect(skin.morphTargetInfluences).toEqual(closed);
    actor.setAnimation("idle", 0);
    expect(skin.morphTargetInfluences).toEqual(second.morphTargetInfluences);
    expect(appearanceForId("short").blinkPhase).not.toBe(blinkPhase);
  } finally {
    factory.dispose();
  }
});

it("shares each iris atlas across roles and releases it once per renderer", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const eyes = (actor: CharacterActor) => {
      const mesh = actor.group.getObjectByName("Eyes") as SkinnedMesh;
      return (mesh.material as MeshStandardMaterial).map!;
    };
    const first = factory.createCharacter({ ...player, role: "batter" });
    const map = eyes(first);
    const dispose = vi.spyOn(map, "dispose");
    const atlases = new Set([map]);
    for (let i = 0; i < 16; i++) {
      const actor = factory.createCharacter({ ...player, id: "roster-" + i, role: "fielder" });
      atlases.add(eyes(actor));
      actor.dispose();
    }
    expect(atlases.size).toBeGreaterThan(1);
    expect(atlases.size).toBeLessThanOrEqual(4);
    first.dispose();
    expect(eyes(factory.createCharacter({ ...player, role: "runner" }))).toBe(map);
    expect(dispose).not.toHaveBeenCalled();
    factory.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  } finally {
    factory.dispose();
  }
});

it("draws the brows together at release and lifts the mouth corners in celebration", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, role: "pitcher" });
    const skin = actor.group.getObjectByName("Skin") as SkinnedMesh;
    const head = actor.group.getObjectByName("head")!;
    actor.group.updateMatrixWorld(true);
    const point = new Vector3();
    const vertex = (i: number) =>
      head.worldToLocal(skin.localToWorld(skin.getVertexPosition(i, point)));
    const landmarks = [new Vector3(0.016, 0.055, 0.11), new Vector3(0.024, -0.033, 0.099)];
    const indices = landmarks.map((landmark) => {
      let best = -1,
        distance = 0.006;
      for (let i = 0; i < skin.geometry.attributes.position.count; i++) {
        const gap = vertex(i).distanceTo(landmark);
        if (gap < distance) {
          best = i;
          distance = gap;
        }
      }
      expect(best).toBeGreaterThanOrEqual(0);
      return best;
    });
    const rest = indices.map((i) => vertex(i).clone());
    actor.setAnimation("pitch", 0.58);
    actor.group.updateMatrixWorld(true);
    expect(vertex(indices[0]).y).toBeLessThan(rest[0].y - 0.0015);
    expect(vertex(indices[0]).x).toBeLessThan(rest[0].x - 0.0005);
    actor.setAnimation("celebrate", 0.55);
    actor.group.updateMatrixWorld(true);
    expect(vertex(indices[1]).y).toBeGreaterThan(rest[1].y + 0.002);
    expect(vertex(indices[1]).x).toBeGreaterThan(rest[1].x + 0.001);
  } finally {
    factory.dispose();
  }
});

it("keeps the pitcher's gaze near home as the body coils, releases, and follows through", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    for (const handedness of ["L", "R"] as const) {
      const actor = factory.createCharacter({ ...player, role: "pitcher", handedness });
      actor.group.rotation.y = Math.PI;
      const head = actor.group.getObjectByName("head")!;
      for (const action of ["pitch", "stretch"] as const) {
        for (const p of [0, 0.2, 0.33, 0.46, 0.58, 0.7, 0.8, 0.9, 1]) {
          actor.setAnimation(action, p);
          const look = head.getWorldDirection(new Vector3());
          expect(-look.z, action + " at " + p).toBeGreaterThan(0.94);
        }
      }
    }
  } finally {
    factory.dispose();
  }
});

it.each(["R", "L"] as const)(
  "tracks from the release point to the plate with both eyes on a %s hitter",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const sign = handedness === "R" ? 1 : -1;
      const actor = factory.createCharacter({ ...player, role: "batter", handedness });
      actor.group.position.set(sign * 0.87, 0, -0.03);
      actor.group.rotation.y = (-sign * Math.PI) / 2;
      const head = actor.group.getObjectByName("head")!;
      const eyes = actor.group.getObjectByName("Eyes") as SkinnedMesh;
      const bind =
        eyes.skeleton.boneInverses[eyes.skeleton.bones.findIndex((bone) => bone === head)];
      const { position } = eyes.geometry.attributes;
      const poles = [-1, 1].map((side) => {
        const center = new Vector3(side * 0.0295, 0.039, 0.086);
        const point = new Vector3();
        let front = -1,
          max = 0;
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(bind);
          if (point.x * side > 0 && point.z > max) {
            max = point.z;
            front = i;
          }
        }
        return { center, front };
      });
      for (const action of ["swing", "miss", "bunt", "check", "take"] as const) {
        for (const p of [0, 0.54, 0]) {
          actor.setAnimation(action, p);
          actor.group.updateMatrixWorld(true);
          const target = p === 0 ? new Vector3(0, 1.8, 17) : new Vector3(...CONTACT);
          for (const { center, front } of poles) {
            const origin = head.localToWorld(center.clone());
            const pupil = eyes.localToWorld(eyes.getVertexPosition(front, new Vector3()));
            const gaze = pupil.clone().sub(origin).normalize();
            const aim = target.clone().sub(origin).normalize();
            const label = action + " at " + p;
            expect(gaze.dot(aim), label).toBeGreaterThan(0.977);
            expect(head.getWorldDirection(new Vector3()).dot(aim), label).toBeGreaterThan(0.92);
          }
        }
      }
      actor.setAnimation("run", 0.3);
      expect(eyes.morphTargetInfluences?.every((weight) => weight === 0)).toBe(true);
    } finally {
      factory.dispose();
    }
  },
);

it("lifts the visor clear of the rear hand after squaring for a bunt", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter({ ...player, id: "roster-1738", role: "batter" });
    actor.group.position.set(0.87, 0, -0.03);
    actor.group.rotation.y = -Math.PI / 2;
    const bat = actor.group.getObjectByName("baseballBat")!;
    const helmet = actor.group.getObjectByName("battingHelmet") as Mesh;
    const visor = helmet.geometry.attributes.position;
    const point = new Vector3();
    const nearest = new Vector3();
    const grip = new Line3(new Vector3(), new Vector3(0, 0.25, 0));
    for (const p of [0.72, 0.75, 0.78, 0.81, 0.84]) {
      actor.setAnimation("bunt", p);
      actor.group.updateMatrixWorld(true);
      let distance = Infinity;
      const transform = bat.matrixWorld.clone().invert().multiply(helmet.matrixWorld);
      for (let i = 0; i < visor.count; i++) {
        point.fromBufferAttribute(visor, i).applyMatrix4(transform);
        grip.closestPointToPoint(point, true, nearest);
        distance = Math.min(distance, point.distanceTo(nearest));
      }
      expect(distance, "bunt recovery at " + p).toBeGreaterThan(0.085);
    }
  } finally {
    factory.dispose();
  }
});
