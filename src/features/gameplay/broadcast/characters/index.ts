import {
  Bone,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { appearanceForId } from "./appearance";
import { addEquipment } from "./equipment";
import { poseBat, setFingerGrip } from "./grip";
import { animationPose } from "./poses";
import type { AnimationName, CharacterFactory, CharacterOptions } from "./types";
import { uniformTexture } from "./uniform";

export type {
  AnimationName,
  CharacterActor,
  CharacterFactory,
  CharacterOptions,
  CharacterRole,
} from "./types";

const ASSETS = import.meta.env.BASE_URL + "broadcast/players/v1/";
const TEXTURES = [
  "skin-light.jpg",
  "skin-medium.jpg",
  "skin-dark.jpg",
  "hair.webp",
  "eyes.jpg",
  "uniform.jpg",
  "cleats.jpg",
];

function disposeTree(root: Object3D) {
  const materials = new Set<Mesh["material"]>();
  const geometries = new Set<Mesh["geometry"]>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    geometries.add(node.geometry);
    materials.add(node.material);
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => {
    if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
    else material.dispose();
  });
}

function makeMaterial(
  map: Texture,
  properties: ConstructorParameters<typeof MeshStandardMaterial>[0] = {},
) {
  return new MeshStandardMaterial({ map, roughness: 0.76, ...properties });
}

function loadTexture(loader: TextureLoader, file: string) {
  return loader.loadAsync(ASSETS + file).then((texture) => {
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    return texture;
  });
}

/** Asset data is shared per renderer; each actor retains its own pose and uniform. */
export async function loadCharacterFactory(): Promise<CharacterFactory> {
  const loader = new TextureLoader();
  const requests = await Promise.allSettled([
    new GLTFLoader().loadAsync(ASSETS + "player.glb"),
    ...TEXTURES.map((name) => loadTexture(loader, name)),
  ]);
  const failed = requests.find((result) => result.status === "rejected");
  if (failed) {
    for (const entry of requests) {
      if (entry.status !== "fulfilled") continue;
      if (entry.value instanceof Texture) entry.value.dispose();
      else disposeTree(entry.value.scene);
    }
    throw new Error("Could not load the local baseball player assets", { cause: failed.reason });
  }
  const loaded = requests.map((entry) => {
    if (entry.status !== "fulfilled") throw new Error("Missing player asset");
    return entry.value;
  });
  const [gltf, ...maps] = loaded;
  if (gltf instanceof Texture || maps.some((map) => !(map instanceof Texture))) {
    for (const asset of loaded) {
      if (asset instanceof Texture) asset.dispose();
      else disposeTree(asset.scene);
    }
    throw new Error("Unexpected player asset format");
  }
  const textures = maps as Texture[];
  const template = gltf.scene;
  const requiredMeshes = ["Skin", "Uniform", "Hair", "Eyes", "Footwear"];
  const requiredBones = [
    "hips",
    "upperChest",
    "head",
    "leftHand",
    "rightHand",
    "leftFoot",
    "rightFoot",
  ];
  const validRig =
    requiredMeshes.every((name) => template.getObjectByName(name) instanceof SkinnedMesh) &&
    requiredBones.every((name) => template.getObjectByName(name) instanceof Bone);
  if (!validRig) {
    disposeTree(template);
    textures.forEach((map) => map.dispose());
    throw new Error("The local baseball player rig is incomplete");
  }
  const skinMaterials = textures.slice(0, 3).map((map) => makeMaterial(map, { roughness: 0.64 }));
  const eyeMaterial = makeMaterial(textures[4], { roughness: 0.24 });
  const footwearMaterial = makeMaterial(textures[6], { color: 0xb9bfc7 });
  const hairMaterials = [0x282222, 0x392b20, 0x72513a, 0x212329].map((color) =>
    makeMaterial(textures[3], { color, alphaTest: 0.35 }),
  );
  const actors = new Set<() => void>();
  let disposed = false;

  function createCharacter(options: CharacterOptions) {
    if (disposed) throw new Error("The baseball player factory is disposed");
    const group = new Group();
    const appearance = appearanceForId(options.id);
    const model = clone(template);
    model.scale.set(appearance.width, appearance.height, appearance.depth);
    group.add(model);
    const uniform = uniformTexture(textures[5], options);
    const uniformMaterial = makeMaterial(uniform);
    const bones = new Map<string, Bone>();
    const skeletons = new Set<SkinnedMesh["skeleton"]>();
    model.traverse((node) => {
      if (node instanceof Bone) bones.set(node.name, node);
      if (!(node instanceof Mesh)) return;
      node.castShadow = node.receiveShadow = true;
      if (node instanceof SkinnedMesh) {
        node.frustumCulled = false;
        skeletons.add(node.skeleton);
      }
      switch (node.name) {
        case "Skin":
          node.material = skinMaterials[appearance.skin];
          if (node.morphTargetInfluences) {
            node.morphTargetInfluences[0] = appearance.nose;
            node.morphTargetInfluences[1] = appearance.jaw;
          }
          break;
        case "Eyes":
          node.material = eyeMaterial;
          break;
        case "Hair":
          node.material = hairMaterials[appearance.hair];
          break;
        case "Uniform":
          node.material = uniformMaterial;
          break;
        case "Footwear":
          node.material = footwearMaterial;
          break;
      }
    });
    const equipment = addEquipment(model, options);
    equipment.forEach((object) =>
      object.traverse((node) => {
        if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
      }),
    );
    const position = new Vector3();
    let actorDisposed = false;

    const actor = {
      group,
      setAnimation(animation: AnimationName, progress: number) {
        if (actorDisposed) return;
        const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
        const pose = animationPose(animation, p, options.role);
        const mirror = options.handedness === "L";
        for (const [name, bone] of bones) {
          let key = name;
          if (mirror && name.startsWith("left")) key = "right" + name.slice(4);
          if (mirror && name.startsWith("right")) key = "left" + name.slice(5);
          const rotation = pose[key] ?? [0, 0, 0];
          bone.rotation.set(
            rotation[0],
            mirror ? -rotation[1] : rotation[1],
            mirror ? -rotation[2] : rotation[2],
          );
        }
        setFingerGrip(bones, ["batter", "catcher", "pitcher", "fielder"].includes(options.role));
        if (options.role === "batter") poseBat(model, bones, animation, p, mirror);
        // Recenter the posed skeleton on its supporting foot; the scene owns
        // horizontal movement and the authoritative base/outcome positions.
        model.position.y = 0;
        group.updateWorldMatrix(true, true);
        const feet = ["leftFoot", "rightFoot"].map((name) => {
          const bone = bones.get(name);
          if (!bone) return 0;
          bone.getWorldPosition(position);
          group.worldToLocal(position);
          return position.y;
        });
        model.position.y = 0.085 * appearance.height - Math.min(...feet);
        if (animation === "jump") model.position.y += Math.sin(p * Math.PI) * 0.28;
      },
      dispose() {
        if (actorDisposed) return;
        actorDisposed = true;
        group.removeFromParent();
        equipment.forEach(disposeTree);
        skeletons.forEach((skeleton) => skeleton.dispose());
        uniform.dispose();
        uniformMaterial.dispose();
        actors.delete(actor.dispose);
      },
    };
    actors.add(actor.dispose);
    actor.setAnimation("idle", 0);
    return actor;
  }

  return {
    createCharacter,
    dispose() {
      if (disposed) return;
      disposed = true;
      [...actors].forEach((dispose) => dispose());
      disposeTree(template);
      [...skinMaterials, ...hairMaterials, eyeMaterial, footwearMaterial].forEach((material) =>
        material.dispose(),
      );
      textures.forEach((texture) => texture.dispose());
    },
  };
}
