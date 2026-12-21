import { Group, Mesh, MeshBasicMaterial } from "three";

import type { Ballpark, CreateBallpark, QualityLevel } from "../types";
import { buildBowl } from "./bowl";
import { createCrowd } from "./crowd";
import { loadCrowd } from "./crowd/library";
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
  const { scene, renderer, quality, timeOfDay, teams, identity, baseUrl } = options;
  const library = await loadCrowd(baseUrl);
  const atmosphere = ATMOSPHERES[timeOfDay];
  const design = designFor(identity, teams[1]);
  const detail = createDetailTexture(DETAIL_SIZE[quality]);
  detail.anisotropy = quality === "low" ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const root = new Group();
  root.name = "ballpark";
  const sky = createSky(detail, atmosphere, timeOfDay === "night");
  const lighting = createLighting(scene, renderer, quality, atmosphere, sky);
  const ground = createGround(detail, design, quality !== "low");
  const sheet = createSignSheet(design, quality !== "low");

  const builders = {
    masonry: new MeshBuilder(),
    painted: new MeshBuilder(),
    metal: new MeshBuilder(),
    glow: new MeshBuilder(),
  };
  buildBowl(builders, design);
  buildDugouts(teams, builders, design);
  const fences = createFences(design, sheet, builders.painted, builders.metal);
  const board = createScoreboard(
    design,
    teams,
    builders.painted,
    builders.metal,
    timeOfDay === "day" ? 1.1 : 0.95,
  );
  const around = createSurroundings(
    design,
    atmosphere,
    detail,
    builders,
    quality === "low" ? 0.55 : 1,
  );

  const surfaces = createSurfaces(detail);
  const glow = createGlass(0.1 + atmosphere.floodlights * 1.1);
  const structures = (["masonry", "painted", "metal"] as const).map((kind) => {
    const mesh = new Mesh(builders[kind].build(), surfaces[kind]);
    mesh.receiveShadow = true;
    mesh.castShadow = quality !== "low";
    return mesh;
  });
  const windows = new Mesh(builders.glow.build(), glow);
  const seats = createSeats(design, quality);
  const crowd = createCrowd({ library, detail, quality, teams, identity });

  root.add(sky, lighting.group, ground.group, fences.group, board.group, around.group);
  root.add(...structures, windows, seats.group, crowd.group);
  scene.add(root);

  let still = false;
  const park: Ballpark = {
    update: (time, _dt, camera) => {
      lighting.update(camera);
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
    dispose: () => {
      scene.remove(root);
      for (const part of [lighting, ground, fences, board, around, seats, crowd]) part.dispose();
      for (const mesh of [...structures, windows, sky]) mesh.geometry.dispose();
      Object.values(surfaces).forEach((s) => s.dispose());
      (sky.material as MeshBasicMaterial).dispose();
      glow.dispose();
      sheet.texture.dispose();
      detail.dispose();
    },
  };
  return park;
};
