import type { TimeOfDay } from "@feat/gameplay/broadcast/ui/preferences";
import * as THREE from "three";

import { createArchitecture } from "./architecture";
import { createAtmosphere, createScenery } from "./atmosphere";
import type { CrowdFrame } from "./crowdMotion";
import { createField } from "./field";
import { createMaterials, disposeMaterials, type StadiumQuality } from "./materials";
import { createExteriorGround } from "./sceneGround";
import { createScoreboard, type StadiumScore } from "./scoreboard";
import { loadSpectatorParts, type SpectatorPart } from "./spectators";
import { createStands } from "./stands";

export interface StadiumHandle {
  group: THREE.Group;
  setQuality(quality: StadiumQuality): void;
  setTimeOfDay(time: TimeOfDay): void;
  setCrowdFrame(frame: CrowdFrame): void;
  setView(camera: THREE.PerspectiveCamera): void;
  setScoreboard(score: StadiumScore): void;
  dispose(): void;
}

// All geometry, textures and lights belong to this scene handle.
// Nothing here observes/dispatches game state or consumes simulation randomness.
export async function createStadium(
  scene: THREE.Scene,
  quality: StadiumQuality = "high",
  signal?: AbortSignal,
): Promise<StadiumHandle> {
  signal?.throwIfAborted();
  const group = new THREE.Group();
  group.name = "Legends Ballpark";
  const previousFog = scene.fog;
  const materials = await createMaterials(quality, signal);
  const atmosphere = createAtmosphere(group);
  let disposed = false;
  let spectatorParts: SpectatorPart[] = [];
  let chairGeometries: THREE.BufferGeometry[] = [];
  let boxes: ReturnType<typeof createStands>["boxes"] | undefined;
  let bench: ReturnType<typeof createArchitecture> | undefined;
  let currentQuality = quality;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    scene.remove(group);
    if (scene.fog === atmosphere.fog) scene.fog = previousFog;
    const geometries = new Set<THREE.BufferGeometry>(chairGeometries);
    boxes?.dispose();
    bench?.dispose();
    boxes?.geometries.forEach((g) => geometries.add(g));
    const uniqueMaterials = new Set<THREE.Material>(Object.values(materials));
    for (const part of spectatorParts) {
      geometries.add(part.geometry);
      geometries.add(part.lowGeometry);
      uniqueMaterials.add(part.material);
    }
    group.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        geometries.add(child.geometry);
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((mat) => uniqueMaterials.add(mat));
      }
      if (child instanceof THREE.InstancedMesh) child.dispose();
    });
    geometries.forEach((geometry) => geometry.dispose());
    disposeMaterials(uniqueMaterials);
    atmosphere.dispose();
    group.clear();
  };
  try {
    signal?.throwIfAborted();
    spectatorParts = await loadSpectatorParts(signal);
    signal?.throwIfAborted();
    createField(group, materials);
    createExteriorGround(group, materials);
    const stands = createStands(group, {
      materials,
      quality,
      spectators: spectatorParts,
    });
    chairGeometries = stands.geometries;
    boxes = stands.boxes;
    bench = createArchitecture(group, materials);
    const skyline = createScenery(group);
    const floodlights = new Set<THREE.MeshStandardMaterial>();
    group.traverse((child) => {
      if (
        child instanceof THREE.Mesh &&
        child.material instanceof THREE.MeshStandardMaterial &&
        child.material.name === "Floodlights"
      )
        floodlights.add(child.material);
    });
    const setScoreboard = createScoreboard(group, materials);
    const setQuality = (value: StadiumQuality) => {
      atmosphere.setQuality(value);
      stands.setQuality(value);
      currentQuality = value;
      const anisotropy = { low: 1, medium: 2, high: 4, ultra: 8 }[value];
      for (const surface of [materials.turf, materials.clay, materials.track, materials.concrete]) {
        for (const map of [surface.map, surface.bumpMap, surface.normalMap, surface.roughnessMap]) {
          if (map && map.anisotropy !== anisotropy) {
            map.anisotropy = anisotropy;
            map.needsUpdate = true;
          }
        }
      }
    };
    setQuality(quality);
    scene.fog = atmosphere.fog;
    scene.add(group);
    return {
      group,
      setQuality,
      setTimeOfDay(time) {
        if (disposed) return;
        const { lamps, windows } = atmosphere.setTimeOfDay(time);
        skyline.emissiveIntensity = windows;
        for (const emitter of floodlights) emitter.emissiveIntensity = lamps;
      },
      setScoreboard,
      setCrowdFrame(frame) {
        stands.setCrowdFrame(frame);
        bench?.update(frame);
      },
      setView: (camera) => stands.setView(camera, currentQuality),
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
