import { Group, type Material, Mesh, OrthographicCamera, type Texture } from "three";

import type { Ballpark, CreateBallpark, QualityLevel } from "../types";
import { buildBowl } from "./bowl";
import { createCrowd } from "./crowd";
import { type CrowdLibrary, loadCrowd, loadNeighbours } from "./crowd/library";
import { designFor } from "./design";
import { createDetailTexture } from "./detailTexture";
import { buildDugouts } from "./dugouts";
import { createFences } from "./fences";
import { loadFieldLogos } from "./fieldLogos";
import { createGround } from "./ground";
import { createLighting } from "./lighting";
import { createGlass, createSurfaces } from "./materials";
import { MeshBuilder } from "./meshBuilder";
import { loadPhotos, type Photos } from "./photos";
import { createScoreboard } from "./scoreboard";
import { createSeats } from "./seats";
import { createSignSheet } from "./signs";
import { ATMOSPHERES, createSky } from "./sky";
import { createSurroundings } from "./surroundings";

const DETAIL_SIZE: Record<QualityLevel, number> = { low: 256, medium: 512, high: 512, ultra: 1024 };

/** Sees every section at once, from far enough off to use the lightest seats and fans. */
const OVERHEAD = new OrthographicCamera(-250, 250, 250, -250, 1, 900);
OVERHEAD.position.set(0, 450, -40);
OVERHEAD.lookAt(0, 0, -40);

export const createBallpark: CreateBallpark = async (options) => {
  const { baseUrl, quality, renderer } = options;
  const sharp = quality === "low" ? 2 : Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const [library, photos, logos] = await Promise.all([
    loadCrowd(baseUrl, sharp),
    loadPhotos(baseUrl, sharp, options.timeOfDay),
    loadFieldLogos(options.teams[1], { quality, anisotropy: sharp, draw: options.drawFieldLogo }),
  ]);
  const undo: (() => void)[] = [];
  const dispose = (): void => {
    while (undo.length) undo.pop()!();
  };
  try {
    return assemble(options, { library, photos, logos }, sharp, undo, dispose);
  } catch (error) {
    // Half a park would leak GPU memory and leave the scene lit for a stadium that is not there.
    dispose();
    throw error;
  }
};

const assemble = (
  options: Parameters<CreateBallpark>[0],
  { library, photos, logos }: { library: CrowdLibrary; photos: Photos; logos: Texture },
  anisotropy: number,
  undo: (() => void)[],
  dispose: () => void,
): Ballpark => {
  /** Remembers how to undo each piece as soon as it exists. */
  const own = <T extends { dispose(): void }>(part: T): T => {
    undo.push(() => part.dispose());
    return part;
  };
  own(library);
  own(photos);
  own(logos);
  const { scene, renderer, quality, timeOfDay, teams, identity } = options;
  const atmosphere = ATMOSPHERES[timeOfDay];
  const design = designFor(identity, teams[1]);
  const detail = own(createDetailTexture(DETAIL_SIZE[quality]));
  detail.anisotropy = anisotropy;

  const root = new Group();
  root.name = "ballpark";
  const sky = createSky(detail, atmosphere, timeOfDay === "night", photos.sky);
  own(sky.geometry);
  own(sky.material as Material);
  const lighting = own(createLighting(scene, renderer, quality, atmosphere, sky));
  const ground = own(createGround(detail, { ...photos, logos }, design, quality !== "low"));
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
  const inStands = atmosphere.floodlights > 0.8 ? 0.62 : 1;
  const neighbours = () => loadNeighbours(options.baseUrl, anisotropy);
  const crowd = own(
    createCrowd({
      drawLogo: options.drawFieldLogo,
      library,
      quality,
      teams,
      identity,
      neighbours,
      light: inStands,
    }),
  );
  const board = own(
    createScoreboard({
      design,
      teams,
      builders,
      brightness: timeOfDay === "day" ? 1.1 : 0.95,
      small: quality === "low" || quality === "medium",
    }),
  );
  const around = own(
    createSurroundings(design, atmosphere, detail, photos, builders, quality === "low" ? 0.55 : 1),
  );

  const surfaces = createSurfaces(detail, photos.concrete);
  Object.values(surfaces).forEach(own);
  const glow = own(createGlass(0.1 + atmosphere.floodlights * 1.1));
  const structures = (["masonry", "painted", "metal"] as const).map((kind) => {
    const mesh = new Mesh(own(builders[kind].build()), surfaces[kind]);
    mesh.receiveShadow = true;
    mesh.castShadow = quality !== "low";
    return mesh;
  });
  const windows = new Mesh(own(builders.glow.build()), glow);
  const seats = own(createSeats(design, quality, inStands));

  root.add(sky, lighting.group, ground.group, fences.group, board.group, around.group);
  root.add(...structures, windows, seats.group, crowd.group);
  scene.add(root);
  undo.push(() => scene.remove(root));
  crowd.update(0, OVERHEAD);
  seats.update(OVERHEAD);
  lighting.settle(root);

  let still = false;
  const park: Ballpark = {
    update: (time, _dt, camera) => {
      camera.updateMatrixWorld();
      lighting.update(camera);
      around.update(camera);
      seats.update(camera);
      crowd.update(time, camera);
      board.update(time, still, camera);
    },
    react: crowd.react,
    keepTime: crowd.keepTime,
    setScoreboard: board.show,
    watchBall: (at, soon) => {
      crowd.setFocus(at);
      crowd.expect(soon);
    },
    setPortrait: board.setPortrait,
    setLivePicture: board.setLivePicture,
    openGate: fences.openGate,
    turnSign: fences.turnSign,
    wantsLivePicture: board.wantsLivePicture,
    film: (time, camera) => {
      camera.updateMatrixWorld();
      const back = [seats.film(camera), crowd.film(time, camera)];
      around.update(camera);
      around.setTrees(quality === "high" || quality === "ultra");
      return () => {
        around.setTrees(true);
        back.forEach((restore) => restore());
      };
    },
    keepClear: crowd.keepClear,
    setReducedMotion: (reduced) => {
      still = reduced;
      crowd.setReducedMotion(reduced);
    },
    dispose,
  };
  return park;
};
