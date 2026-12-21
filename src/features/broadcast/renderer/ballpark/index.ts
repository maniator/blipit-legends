import { Group, type Material, Mesh } from "three";

import type { Ballpark, CreateBallpark, QualityLevel } from "../types";
import { buildBowl } from "./bowl";
import { createCrowd } from "./crowd";
import { type CrowdLibrary, loadCrowd } from "./crowd/library";
import { designFor } from "./design";
import { createDetailTexture } from "./detailTexture";
import { buildDugouts } from "./dugouts";
import { createFences } from "./fences";
import { createGround } from "./ground";
import { createLighting } from "./lighting";
import { createGlass, createSurfaces } from "./materials";
import { MeshBuilder } from "./meshBuilder";
import { createScoreboard } from "./scoreboard";
import { createSeats } from "./seats";
import { createSignSheet } from "./signs";
import { ATMOSPHERES, createSky } from "./sky";
import { createSurroundings } from "./surroundings";

const DETAIL_SIZE: Record<QualityLevel, number> = { low: 256, medium: 512, high: 512, ultra: 1024 };

export const createBallpark: CreateBallpark = async (options) => {
  const library = await loadCrowd(options.baseUrl);
  const undo: (() => void)[] = [];
  const dispose = (): void => {
    while (undo.length) undo.pop()!();
  };
  try {
    return assemble(options, library, undo, dispose);
  } catch (error) {
    // Half a park would leak GPU memory and leave the scene lit for a stadium that is not there.
    dispose();
    throw error;
  }
};

const assemble = (
  options: Parameters<CreateBallpark>[0],
  library: CrowdLibrary,
  undo: (() => void)[],
  dispose: () => void,
): Ballpark => {
  /** Remembers how to undo each piece as soon as it exists. */
  const own = <T extends { dispose(): void }>(part: T): T => {
    undo.push(() => part.dispose());
    return part;
  };
  own(library);
  const { scene, renderer, quality, timeOfDay, teams, identity } = options;
  const atmosphere = ATMOSPHERES[timeOfDay];
  const design = designFor(identity, teams[1]);
  const detail = own(createDetailTexture(DETAIL_SIZE[quality]));
  detail.anisotropy =
    quality === "low" ? 2 : Math.min(16, renderer.capabilities.getMaxAnisotropy());

  const root = new Group();
  root.name = "ballpark";
  const sky = createSky(detail, atmosphere, timeOfDay === "night");
  own(sky.geometry);
  own(sky.material as Material);
  const lighting = own(createLighting(scene, renderer, quality, atmosphere, sky));
  const ground = own(createGround(detail, design, quality !== "low"));
  const sheet = createSignSheet(design, quality !== "low");
  own(sheet.texture);

  const builders = {
    masonry: new MeshBuilder(),
    painted: new MeshBuilder(),
    metal: new MeshBuilder(),
    glow: new MeshBuilder(),
  };
  buildBowl(builders, design);
  buildDugouts(teams, builders, design);
  const fences = own(createFences(design, sheet, builders.painted, builders.metal));
  const board = own(
    createScoreboard(
      design,
      teams,
      builders.painted,
      builders.metal,
      timeOfDay === "day" ? 1.1 : 0.95,
    ),
  );
  const around = own(
    createSurroundings(design, atmosphere, detail, builders, quality === "low" ? 0.55 : 1),
  );

  const surfaces = createSurfaces(detail);
  Object.values(surfaces).forEach(own);
  const glow = own(createGlass(0.1 + atmosphere.floodlights * 1.1));
  const structures = (["masonry", "painted", "metal"] as const).map((kind) => {
    const mesh = new Mesh(own(builders[kind].build()), surfaces[kind]);
    mesh.receiveShadow = true;
    mesh.castShadow = quality !== "low";
    return mesh;
  });
  const windows = new Mesh(own(builders.glow.build()), glow);
  const seats = own(createSeats(design, quality));
  const crowd = own(createCrowd({ library, detail, quality, teams, identity }));

  root.add(sky, lighting.group, ground.group, fences.group, board.group, around.group);
  root.add(...structures, windows, seats.group, crowd.group);
  scene.add(root);
  undo.push(() => scene.remove(root));

  let still = false;
  const park: Ballpark = {
    update: (time, _dt, camera) => {
      camera.updateMatrixWorld();
      lighting.update(camera);
      around.update(camera);
      seats.update(camera);
      crowd.update(time, camera);
      board.update(time, still);
    },
    react: crowd.react,
    setScoreboard: board.show,
    setReducedMotion: (reduced) => {
      still = reduced;
      crowd.setReducedMotion(reduced);
    },
    dispose,
  };
  return park;
};
