import * as THREE from "three";

import { addGround, point } from "./geometry";
import type { StadiumMaterials } from "./materials";
import { outline, stadiumBowl } from "./stands";

export function createExteriorGround(group: THREE.Group, materials: StadiumMaterials) {
  const path = stadiumBowl();
  const outside = outline(path, 29.5);
  const plaza = outline(path, 36.5);
  const park = outline(path, 42);
  const natural = materials.turf.clone();
  natural.vertexColors = false;
  natural.color.set(0x789160);
  addGround(group, {
    // The aerial pregame camera can see well beyond the tree line.
    // Carry the lawn past the fog plane, including on ultrawide screens.
    points: [point(-650, -650), point(650, -650), point(650, 650), point(-650, 650)],
    holes: [outside],
    material: natural,
    elevation: 0.012,
    tile: 1.4,
  });
  addGround(group, {
    points: plaza,
    holes: [outside],
    material: materials.concrete,
    elevation: 0.022,
    tile: 2.4,
  });
  const drive = materials.track.clone();
  drive.color.set(0x7d8582);
  addGround(group, {
    points: park,
    holes: [plaza],
    material: drive,
    elevation: 0.024,
    tile: 2.4,
  });
}
