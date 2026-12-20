import {
  Bone,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  RGBAFormat,
  SkinnedMesh,
  Sphere,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
} from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { loadModel, loadTextureMap } from "../cache/loadAssets";
import { BOX_DIRT, INFIELD_HEIGHT } from "../model/field";
import { trackLift } from "../model/trackLeap";
import type { AnimatedPlayer, HandTargets } from "../model/types";
import { appearanceForId } from "./appearance";
import { plantArrival } from "./arrival";
import { touchBag } from "./baseTouch";
import { batFinish } from "./bat";
import { battingGloves } from "./battingGloves";
import { plantCatcher, receivePitch } from "./catcherThrow";
import { protectCatch } from "./catchLeap";
import { defensiveRig } from "./defensiveRig";
import { pitchRig } from "./delivery";
import { diveRecovery } from "./diveRecovery";
import { addEquipment } from "./equipment";
import { addBrows, facePose, irisMap, prepareFace } from "./face";
import { feetFirstPose, plantHeel } from "./feetFirst";
import { plantStride, prepareCleats, pursuitProgress, soleHeight } from "./gait";
import { batterGaze, prepareGaze } from "./gaze";
import { poseReadyHands, setFingerGrip } from "./grip";
import { contactRig } from "./handContact";
import { headfirstPose, reachBase } from "./headfirst";
import { hitterRig } from "./hitter";
import { carryGrounder, gatherGrounder, reachBackhand } from "./infieldSteps";
import { fitUniform } from "./jersey";
import { diveEntry, presentLowGlove } from "./lowCatchEntry";
import { moundFooting } from "./mound";
import { animationPose, keyframes } from "./poses";
import { poseTransition } from "./poseTransition";
import { openPickup, pursuitStride } from "./pursuitStride";
import { returnPivot } from "./returnPivot";
import { returnPose, returnThrow } from "./returnThrow";
import { leadFootwork } from "./runnerLead";
import { plantSlidingCatch, slidingCatch } from "./slidingCatch";
import { poseBat } from "./swing";
import { trackLeap } from "./trackLeap";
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

function disposeTree(root: Object3D, disposeSkeletons = true) {
  const materials = new Set<Mesh["material"]>();
  const geometries = new Set<Mesh["geometry"]>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    geometries.add(node.geometry);
    materials.add(node.material);
    if (disposeSkeletons && node instanceof SkinnedMesh) node.skeleton.dispose();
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

/** Shared micro-surface relief, generated without network or simulation RNG. */
function microSurface(): DataTexture {
  const size = 64;
  const bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      const hash = Math.imul(1 + x, 16843009) ^ Math.imul(1 + y, 48271);
      // Very subtle irregular relief rather than painting fixed lighting into the albedo.
      bytes[i] = 128 + ((hash >>> 5) % 37) - 18;
      bytes[i + 1] = 128 + ((hash >>> 13) % 37) - 18;
      bytes[i + 2] = 253;
      bytes[i + 3] = 255;
    }
  }
  const texture = new DataTexture(bytes, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function loadTexture(loader: TextureLoader, file: string, signal?: AbortSignal) {
  return loadTextureMap(loader, ASSETS + file, signal).then((texture) => {
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    return texture;
  });
}

/** Asset data is shared per renderer; each actor retains its own pose and uniform. */
export async function loadCharacterFactory(signal?: AbortSignal): Promise<CharacterFactory> {
  signal?.throwIfAborted();
  const loader = new TextureLoader();
  const requests = await Promise.allSettled([
    loadModel(ASSETS + "player.glb", signal),
    ...TEXTURES.map((name) => loadTexture(loader, name, signal)),
  ]);
  const failed = requests.find((result) => result.status === "rejected");
  if (failed || signal?.aborted) {
    for (const entry of requests) {
      if (entry.status !== "fulfilled") continue;
      if (entry.value instanceof Texture) entry.value.dispose();
      else disposeTree(entry.value.scene);
    }
    signal?.throwIfAborted();
    throw new Error("Could not load the local baseball player assets", { cause: failed?.reason });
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
    "spine",
    "chest",
    "upperChest",
    "head",
    "leftHand",
    "rightHand",
    "leftFoot",
    "rightFoot",
    "leftShin",
    "rightShin",
  ];
  const validRig =
    requiredMeshes.every((name) => template.getObjectByName(name) instanceof SkinnedMesh) &&
    requiredBones.every((name) => template.getObjectByName(name) instanceof Bone);
  if (!validRig) {
    disposeTree(template);
    textures.forEach((map) => map.dispose());
    throw new Error("The local baseball player rig is incomplete");
  }
  const skin = template.getObjectByName("Skin") as SkinnedMesh;
  prepareFace(skin);
  prepareGaze(template.getObjectByName("Eyes") as SkinnedMesh);
  prepareCleats(template.getObjectByName("Footwear") as SkinnedMesh);
  fitUniform(template.getObjectByName("Uniform") as SkinnedMesh);
  textures.slice(0, 3).forEach(addBrows);
  const relief = microSurface();
  let batMap: DataTexture | undefined;
  const getBatMap = () => (batMap ??= batFinish());
  const skinMaterials = textures.slice(0, 3).map((map) =>
    makeMaterial(map, {
      roughness: 0.58,
      vertexColors: skin.geometry.hasAttribute("color"),
      normalMap: relief,
      normalScale: new Vector2(0.22, 0.22),
    }),
  );
  const eyeMaterials = ["#6f482c", "#947548", "#55705a", "#3e798c"].map((tint) =>
    makeMaterial(irisMap(textures[4], tint), { roughness: 0.32 }),
  );
  const gloveMaterials = new Map<number, MeshStandardMaterial>();
  function battingMaterial(skin: number) {
    let material = gloveMaterials.get(skin);
    if (!material) {
      material = skinMaterials[skin].clone();
      material.map = battingGloves(textures[skin]);
      gloveMaterials.set(skin, material);
    }
    return material;
  }
  const footwearMaterial = makeMaterial(textures[6], { color: 0xb9bfc7 });
  // The underlying textured mesh is already shaded dark brown. Multiplying it by
  // nearly-black tint obliterates strands and silhouette detail.
  const hairMaterials = [0xaba39e, 0xc3a48c, 0xe1c0a4, 0x939ba5].map((color, i) => {
    const hair = makeMaterial(textures[3], {
      color,
      alphaTest: 0.35,
      roughness: 0.72,
      side: DoubleSide,
    });
    hair.color.multiplyScalar([2.1, 3.3, 5.8, 1.9][i]);
    return hair;
  });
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
    const uniformMaterial = makeMaterial(uniform, {
      roughness: 0.87,
      side: DoubleSide,
      normalMap: relief,
      normalScale: new Vector2(0.3, 0.3),
    });
    const bones = new Map<string, Bone>();
    const skeletons = new Set<SkinnedMesh["skeleton"]>();
    model.traverse((node) => {
      if (node instanceof Bone) bones.set(node.name, node);
      if (!(node instanceof Mesh)) return;
      node.castShadow = node.receiveShadow = true;
      if (node instanceof SkinnedMesh) {
        // All GLB mesh sections are in the same model-local coordinates. A
        // conservative fixed whole-body envelope contains animated limbs even
        // when diving/jumping and avoids per-frame skinned-vertex bound updates.
        node.boundingSphere = new Sphere(new Vector3(0, 0.88, 0), 1.6);
        node.frustumCulled = true;
        skeletons.add(node.skeleton);
      }
      switch (node.name) {
        case "Skin":
          node.material =
            options.role === "batter" || options.role === "runner"
              ? battingMaterial(appearance.skin)
              : skinMaterials[appearance.skin];
          break;
        case "Eyes":
          node.material = eyeMaterials[appearance.iris];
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
    const express = facePose(model.getObjectByName("Skin") as SkinnedMesh, appearance);
    const track =
      options.role === "batter"
        ? batterGaze(model.getObjectByName("Eyes") as SkinnedMesh, options.handedness === "L")
        : undefined;
    const equipment = addEquipment(model, options, getBatMap);
    const contact = contactRig(model, {
      bones,
      leftHanded: options.handedness === "L",
      pitcher: options.role === "pitcher",
    });
    equipment.forEach((object) =>
      object.traverse((node) => {
        if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
      }),
    );
    const position = new Vector3();
    const fielding = defensiveRig(group, model, bones, options.handedness === "L");
    const hitting =
      options.role === "batter"
        ? hitterRig(group, model, bones, options.id, options.handedness === "L")
        : undefined;
    const pitching =
      options.role === "pitcher"
        ? pitchRig(group, model, bones, options.handedness === "L")
        : undefined;
    const drive = pitching?.drive;
    const mix =
      (drive || hitting || options.role === "fielder") &&
      poseTransition(model, bones, options.handedness === "L");
    const footing = drive && moundFooting(group, model, bones);
    let actorDisposed = false;

    const actor = {
      group,
      ballPosition: contact.ballPosition,
      setAnimation(
        animation: AnimationName,
        progress: number,
        hands?: HandTargets,
        strideWeight = 1,
        defense?: AnimatedPlayer["defense"],
      ) {
        if (actorDisposed) return;
        const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
        const slide = animation === "slide" ? hands?.slide : undefined;
        const dive = slide?.style === "headfirst";
        const mirror = options.handedness === "L";
        const motionPose =
          defense?.returnStep !== undefined
            ? returnPose(p)
            : defense?.wall
              ? trackLeap(p)
              : slide
                ? (dive ? headfirstPose : feetFirstPose)(p, slide.stride)
                : animation === "slide" && defense
                  ? slidingCatch(p)
                  : animationPose(
                      animation,
                      animation === "run" && defense?.steps
                        ? pursuitProgress(defense.steps, mirror)
                        : p,
                      defense && animation === "field" ? "fielder" : options.role,
                      strideWeight,
                      hands?.celebration,
                    );
        const push = hands?.leadStep;
        const supported = push || hands?.arrival;
        const pose =
          push && animation === "run" && push.drive < 0.8
            ? keyframes(
                [
                  [0, animationPose("lead", push.length ? 1 : 0, "runner")],
                  [1, motionPose],
                ],
                push.drive / 0.8,
              )
            : motionPose;
        express?.(animation, p);
        track?.(animation, p);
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
        setFingerGrip(
          bones,
          options.role,
          dive ? "dive" : animation,
          p,
          hands?.flipOpen ?? hands?.guard ?? hands?.backhand ?? defense?.signal,
        );
        if (!hands) poseReadyHands(bones, options.role, animation, p, mirror);
        // Recenter the posed skeleton on its supporting foot; the scene owns
        // horizontal movement and the authoritative base/outcome positions.
        model.position.set(0, 0, 0);
        const moving = animation === "run" || animation === "walk" || defense?.stride !== undefined;
        if (moving && !defense?.steps) {
          model.position.y =
            appearance.height *
            plantStride(
              bones,
              defense?.stride ?? p,
              animation === "walk",
              mirror,
              appearance.depth,
              supported ? 1 : strideWeight,
            );
        }
        // Apply the split step after the stride solver has placed the legs.
        // Applying it before that solve erases the defender's first weight shift.
        if (defense?.ready) fielding.ready(defense.ready);
        if (options.role === "fielder" && (animation === "idle" || animation === "run")) {
          // Carry the empty mitt outside the thigh during the split step.
          // Keep that width into the first stride toward a ground ball.
          const open = defense?.steps?.infield ? 1 : defense?.ready;
          if (open && !hands?.glove) {
            // Give the rising knee room during acceleration, relaxing
            // back into the normal arm swing as the split step fades.
            const spread =
              animation === "run"
                ? (0.24 - 0.04 * open) * Math.sin((Math.PI / 2) * Math.min(1, 5 * open))
                : 0.2 * open;
            bones.get(mirror ? "rightUpperArm" : "leftUpperArm")!.rotation.z += mirror
              ? -spread
              : spread;
          }
        }
        if (animation === "run" && (defense?.steps?.infield || defense?.steps?.roller))
          carryGrounder(bones, mirror, defense.steps);
        if (defense && (animation === "field" || animation === "throw")) fielding.squareFeet();
        if ((moving || animation === "jump") && defense?.steps) {
          pursuitStride(group, model, bones, defense.steps, undefined, pitching?.landing);
          if (defense.steps.lowReach) presentLowGlove(bones, mirror, defense.steps.lowReach);
        } else if (!moving || (!supported && strideWeight < 1) || defense?.ready) {
          model.position.y = 0;
          group.updateWorldMatrix(true, true);
          const feet = ["leftFoot", "rightFoot"].map((name) => {
            const bone = bones.get(name);
            if (!bone) return 0;
            bone.getWorldPosition(position);
            group.worldToLocal(position);
            // Prone cleats roll onto the toes. Project their local sole
            // onto world Y rather than treating both ankles as upright.
            const matrix = bone.matrixWorld.elements;
            const support =
              animation === "lead" || animation === "dive" || defense?.wall || slide || moving
                ? soleHeight(matrix[5], -matrix[9], animation === "lead" ? matrix[1] : 0)
                : 0.085 * appearance.height;
            return position.y - support;
          });
          model.position.y = -Math.min(...feet);
        }
        if (hands && (animation === "pitch" || animation === "stretch")) {
          drive?.(p, animation === "stretch");
        }
        if (slide)
          (dive ? reachBase : plantHeel)(group, model, bones, { progress: p, mirror, ...slide });
        // While running, solve the plant after mixing the final stride.
        else if (animation === "slide" && defense && !defense.approach?.blend)
          plantSlidingCatch(group, model, bones, p, mirror);
        else if (animation === "slide" && !defense) {
          // The sampled runner position represents the leading cleat.
          // Offset the hips so the foot reaches the base at that instant.
          const foot = bones.get(mirror ? "rightFoot" : "leftFoot")!;
          foot.getWorldPosition(position);
          group.worldToLocal(position);
          const slide = Math.min(1, p / 0.72);
          model.position.z = -position.z * slide;
          model.position.x = -position.x * slide;
        }
        if (animation === "jump" && !defense?.steps)
          model.position.y += defense?.wall ? trackLift(p) : Math.sin(p * Math.PI) * 0.28;
        if (animation === "dive")
          model.position.y += 0.13 * Math.max(0, 1 - ((p - 0.386) / 0.118) ** 2);
        if (animation === "dive" && defense) diveRecovery(group, model, bones, p, mirror);
        if (
          options.role === "catcher" &&
          hands?.glove &&
          !defense &&
          (animation === "receive" || animation === "throw")
        ) {
          plantCatcher(group, model, bones, mirror, hands.pop);
          if (animation === "receive" || hands.pop)
            receivePitch(bones, mirror, hands.glove, hands.pop?.load);
        }
        if (defense?.returnStep !== undefined)
          returnThrow(
            group,
            model,
            bones,
            mirror,
            p,
            defense.returnStep,
            hands?.outfieldDrive !== undefined,
          );
        if (defense) fielding.follow(defense, hands);
        if (defense && (animation === "field" || animation === "throw" || defense.stretch))
          fielding.ground();
        if (defense?.returnPivot) returnPivot(group, model, bones, mirror, defense.returnPivot);
        if (
          animation === "run" &&
          !push &&
          (options.role === "runner" || options.role === "batter")
        ) {
          const fromPlate = Math.hypot(group.position.x, group.position.z);
          const dirt = 1 - Math.max(0, Math.min(1, (fromPlate - 3.45) / 0.7));
          model.position.y += INFIELD_HEIGHT + (BOX_DIRT - INFIELD_HEIGHT) * dirt;
        }
        if (hands?.throughFirst !== undefined || hands?.corner)
          touchBag(group, model, bones, hands);
        if (hands?.arrival) plantArrival(group, model, bones, hands.arrival);
        if (push) leadFootwork(group, model, bones, push);
        if (hitting) {
          hitting.plant(animation, p, hands?.hitting, hands?.duck);
          poseBat(group, {
            stance: hitting.stance,
            bones,
            animation,
            progress: p,
            leftHanded: mirror,
            carry: hands?.carryBat,
            duck: hands?.duck,
            hitting: hands?.hitting,
            barrel: hands?.barrel,
            exit: hands?.boxExit,
          });
          const exit = hands?.boxExit;
          if (mix && moving && exit && exit.step >= 0 && exit.step < 0.32) {
            const t = exit.step / 0.32;
            mix(1 - t * t * (3 - 2 * t), () => {
              // A single non-locomotion sample at the end of the swing.
              // Preserve hand spacing, pivot and weight on the lead leg.
              actor.setAnimation(exit.finish, exit.finish === "swing" ? 0.849 : 0.54 + 0.46 / 1.5, {
                boxExit: exit,
                hitting: hands?.hitting,
              });
            });
          }
        }
        const delivery = defense?.delivery;
        if (moving && !delivery) footing?.();
        if (hands?.barehand) {
          const lean = 0.44 * hands.barehand;
          bones.get("hips")!.rotation.x += lean;
          bones.get("neck")!.rotation.x -= lean;
        }
        if (hands?.backhand) reachBackhand(bones, mirror, hands.backhand);
        // Once planted, the stride solver can lower the hips as the
        // fielder rises. Set that height before attaching a held ball.
        const approach = defense?.approach;
        const fieldSteps = animation === "field" ? defense?.steps : undefined;
        if (fieldSteps && !approach?.blend) pursuitStride(group, model, bones, fieldSteps, 2 * p);
        contact.apply(hands, {
          delivery: animation === "pitch" || animation === "stretch" ? p : 0,
          fielding:
            animation === "field" ||
            animation === "throw" ||
            animation === "catch" ||
            animation === "jump",
        });
        if (defense?.tagPlant?.weight) fielding.balanceHand(defense.tagPlant);
        if (defense?.steps?.leap && hands?.glove)
          protectCatch(bones, { group, mirror, glove: hands.glove, ms: defense.steps.leap.ms });
        if (mix && defense && approach?.blend && !hands?.holding) {
          // Rebuild the incoming stride or a waiting cutoff man on the
          // same clock as the reach, including the first frame of a seek.
          mix(
            approach.blend,
            () => {
              actor.setAnimation(
                defense.role === "cutoff" ? "idle" : "run",
                approach.stride,
                undefined,
                approach.weight,
                {
                  role: defense.role,
                  track: defense.track,
                  flight: defense.flight,
                  steps: defense.steps,
                },
              );
            },
            animation === "field" &&
              (defense.steps?.infield || defense.steps?.roller) &&
              !defense.steps.barehand
              ? "scoop"
              : hands?.guard !== undefined
                ? "receive"
                : undefined,
          );
          if (animation !== "jump" && defense.stride === undefined) fielding.ground();
          if (fieldSteps) pursuitStride(group, model, bones, fieldSteps, 2 * p);
          if (defense.steps && animation === "dive") diveEntry(model, bones, p, mirror);
          if (animation === "slide") plantSlidingCatch(group, model, bones, p, mirror);
        }
        if (defense?.infieldGather)
          gatherGrounder(group, model, bones, mirror, defense.infieldGather);
        if (defense?.force) fielding.footwork(defense.force);
        if (hands?.scoop) openPickup(bones, hands.scoop);
        if (delivery && drive && mix) {
          mix(delivery.weight, () => {
            drive(delivery.progress, false);
            contact.apply(delivery.hands, { delivery: delivery.progress });
          });
          footing?.(delivery.weight);
        }
      },
      dispose() {
        if (actorDisposed) return;
        actorDisposed = true;
        group.removeFromParent();
        // The catcher pad borrows the jersey skeleton. Release all shared
        // skeletons once below, after disposing the equipment meshes.
        equipment.forEach((item) => disposeTree(item, false));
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
      gloveMaterials.forEach((material) => {
        material.map?.dispose();
        material.dispose();
      });
      eyeMaterials.forEach((material) => {
        if (material.map !== textures[4]) material.map?.dispose();
        material.dispose();
      });
      [...skinMaterials, ...hairMaterials, footwearMaterial].forEach((material) =>
        material.dispose(),
      );
      textures.forEach((texture) => texture.dispose());
      relief.dispose();
      batMap?.dispose();
    },
  };
}
