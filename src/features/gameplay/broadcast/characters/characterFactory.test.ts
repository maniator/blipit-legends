import {
  Bone,
  Frustum,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  SkinnedMesh,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";
import type { AnimationName, CharacterOptions } from "./types";

const options: CharacterOptions = {
  id: "player-42",
  name: "Sam Taylor",
  number: 42,
  color: "#193e86",
  role: "batter",
};

beforeEach(mockPlayerTextures);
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
    const battingSkin = skin.material as MeshStandardMaterial;
    const fieldSkin = (pitcher.group.getObjectByName("Skin") as SkinnedMesh)
      .material as MeshStandardMaterial;
    expect(battingSkin.map).not.toBe(fieldSkin.map);
    expect(battingSkin.map?.image).toMatchObject({ width: 1024 });
    const releaseGloves = vi.spyOn(battingSkin.map!, "dispose");
    expect(skin.morphTargetInfluences).toEqual(secondSkin.morphTargetInfluences);
    expect(batter.group.getObjectByName("baseballBat")).toBeInstanceOf(Mesh);
    expect(pitcher.group.getObjectByName("fieldingGlove")?.parent?.name).toBe("leftHand");
    expect(catcher.group.getObjectByName("fieldingGlove")?.parent?.name).toBe("leftHand");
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
    const height = (joint: string) =>
      umpire.group.getObjectByName(joint)!.getWorldPosition(new Vector3()).y;
    const strike = height("leftHand");
    const flexion = (side: string) =>
      Math.abs(umpire.group.getObjectByName(side + "Finger3_2")!.quaternion.w);
    expect(flexion("right")).toBeLessThan(0.9);
    expect(flexion("left")).toBeGreaterThan(0.99);
    umpire.setAnimation("call", 1);
    expect(flexion("right")).toBeGreaterThan(0.99);
    umpire.setAnimation("foul-call", 0.5);
    expect(flexion("right")).toBeGreaterThan(0.99);
    expect(height("leftHand")).toBeGreaterThan(strike);
    for (const hand of ["leftHand", "rightHand"])
      expect(height(hand)).toBeGreaterThan(height("head"));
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
    expect(releaseGloves).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalled();
    expect(() => factory.createCharacter(options)).toThrow("disposed");
  });

  it("maintains a conservative skinned envelope across poses and culls offscreen player meshes", async () => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter(options);
    const meshes: SkinnedMesh[] = [];
    actor.group.traverse((node) => {
      if (node instanceof SkinnedMesh) meshes.push(node);
    });
    expect(meshes).toHaveLength(5);
    const sample = new Vector3();
    const motions: AnimationName[] = [
      "idle",
      "prepare",
      "pitch",
      "stretch",
      "foul-call",
      "swing",
      "miss",
      "bunt",
      "check",
      "take",
      "run",
      "slide",
      "field",
      "catch",
      "throw",
      "celebrate",
      "walk",
      "call",
      "lead",
      "block",
      "tag",
      "dive",
      "jump",
      "receive",
    ];
    let exceeds = false;
    for (const motion of motions) {
      for (const p of [0, 0.33, 0.58, 0.8, 1]) {
        actor.setAnimation(motion, p);
        actor.group.updateWorldMatrix(true, true);
        for (const mesh of meshes) {
          expect(mesh.frustumCulled).toBe(true);
          const count = mesh.geometry.getAttribute("position").count;
          const sphere = mesh.boundingSphere!;
          // Sample real deformed vertices for each mesh and representative
          // keyframe, not just rest-pose geometry or bone positions.
          for (let i = 0; i < count; i += 53) {
            mesh.getVertexPosition(i, sample);
            exceeds ||= sample.distanceTo(sphere.center) > sphere.radius;
          }
        }
      }
    }
    for (const [role, motion] of [
      ["pitcher", "pitch"],
      ["catcher", "receive"],
      ["umpire", "call"],
      ["runner", "slide"],
      ["fielder", "dive"],
    ] as const) {
      const other = factory.createCharacter({ ...options, role });
      for (const p of [0, 0.33, 0.58, 0.8, 1]) {
        other.setAnimation(motion, p);
        other.group.updateWorldMatrix(true, true);
        other.group.traverse((node) => {
          if (!(node instanceof SkinnedMesh)) return;
          const count = node.geometry.getAttribute("position").count;
          const sphere = node.boundingSphere!;
          for (let i = 0; i < count; i += 53) {
            node.getVertexPosition(i, sample);
            exceeds ||= sample.distanceTo(sphere.center) > sphere.radius;
          }
        });
      }
    }
    expect(exceeds).toBe(false);
    const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 120);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld();
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    actor.setAnimation("idle", 0);
    actor.group.updateWorldMatrix(true, true);
    expect(meshes.every((mesh) => frustum.intersectsObject(mesh))).toBe(true);
    actor.group.position.x = 100;
    actor.group.updateWorldMatrix(true, true);
    expect(meshes.every((mesh) => !frustum.intersectsObject(mesh))).toBe(true);
    factory.dispose();
  });

  it("keeps the actual fingers near the bat handle and shares surface relief", async () => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    for (const handedness of ["L", "R"] as const) {
      const actor = factory.createCharacter({ ...options, handedness });
      actor.setAnimation("idle", 0);
      actor.group.updateWorldMatrix(true, true);
      const bat = actor.group.getObjectByName("baseballBat")!;
      const handleStart = bat.localToWorld(new Vector3(0, 0.035, 0));
      const handleAxis = bat
        .localToWorld(new Vector3(0, 0.23, 0))
        .sub(handleStart)
        .normalize();
      for (const side of ["left", "right"]) {
        const finger = actor.group.getObjectByName(side + "Finger3_1") as Bone;
        const curled = finger.quaternion.angleTo(new Bone().quaternion);
        expect(curled).toBeGreaterThan(0.5);
        const offset = finger.getWorldPosition(new Vector3()).sub(handleStart);
        const along = offset.dot(handleAxis);
        expect(along).toBeGreaterThan(-0.07);
        expect(along).toBeLessThan(0.27);
        expect(offset.addScaledVector(handleAxis, -along).length()).toBeLessThan(0.1);
      }
      const skin = actor.group.getObjectByName("Skin") as SkinnedMesh;
      const uniform = actor.group.getObjectByName("Uniform") as SkinnedMesh;
      const relief = (skin.material as MeshStandardMaterial).normalMap;
      expect(relief).not.toBeNull();
      expect(relief).toBe((uniform.material as MeshStandardMaterial).normalMap);
    }
    factory.dispose();
  });

  it("isolates immediate retries and releases maps and rigs decoded after cancellation", async () => {
    const first = await loadExport();
    const second = await loadExport();
    const firstSkin = first.scene.getObjectByName("Skin") as Mesh;
    const disposed = vi.spyOn(firstSkin.geometry, "dispose");
    const fetchAsset = vi.fn(async () => new Response("local asset"));
    vi.stubGlobal("fetch", fetchAsset);
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    let release!: (gltf: GLTF) => void;
    const parse = vi
      .spyOn(GLTFLoader.prototype, "parseAsync")
      .mockImplementationOnce(
        () =>
          new Promise<GLTF>((resolve) => {
            release = resolve;
          }),
      )
      .mockResolvedValueOnce(second);
    const controller = new AbortController();
    try {
      const pending = loadCharacterFactory(controller.signal);
      await vi.waitFor(() => expect(parse).toHaveBeenCalledOnce());
      controller.abort();
      const next = await loadCharacterFactory(new AbortController().signal);
      expect(parse).toHaveBeenCalledTimes(2);
      expect(fetchAsset).toHaveBeenCalledTimes(16);
      expect(fetchAsset).toHaveBeenCalledWith(expect.stringContaining("/player.glb"), {
        signal: controller.signal,
      });
      expect(createUrl).toHaveBeenCalledTimes(14);
      expect(revoke).toHaveBeenCalledTimes(14);
      release(first);
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      expect(disposed).toHaveBeenCalledOnce();
      next.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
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
