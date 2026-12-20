import * as THREE from "three";

import { bullpenScreen } from "../model/bullpen";
import { createBench } from "./bench";
import { point } from "./geometry";
import { type StadiumMaterials, visualNoise } from "./materials";
import { batch, type Dimensions, type NetPanel, netting, type Part } from "./venueParts";

// Coordinates along each foul line from the plate, then outward into foul territory.
// A right-handed local frame keeps the benches and signs facing the diamond.
function sideline(side: number) {
  const yaw = (-side * Math.PI) / 4;
  const position = (along: number, outside: number) =>
    point(side * (along + outside) * Math.SQRT1_2, (along - outside) * Math.SQRT1_2);
  const piece = (
    along: number,
    outside: number,
    y: number,
    size: Dimensions,
    tint?: number,
  ): Part => {
    const { x, z } = position(along, outside);
    return { size, at: [x, y, z], yaw, tint };
  };
  return { position, piece };
}

function dugouts(group: THREE.Group, materials: StadiumMaterials, signs: Part[]) {
  const structure: Part[] = [],
    bench: Part[] = [],
    cubbies: Part[] = [],
    supplies: Part[] = [],
    deck: Part[] = [];
  const crew: Part[] = [],
    panels: NetPanel[] = [];
  for (const side of [-1, 1]) {
    const { piece, position } = sideline(side);
    const trim = 0xd9b16a;
    // Open on the field side with two unguarded entrances at the ends.
    deck.push(piece(19.4, 9.9, 0.05, [17, 0.09, 3.9]));
    structure.push(
      piece(19.4, 11.6, 1.25, [16.8, 2.36, 0.18], 0x405954),
      piece(19.4, 9.95, 2.49, [17.2, 0.16, 4.1], 0x335b57),
      piece(19.4, 8.02, 2.36, [17.2, 0.46, 0.14], 0x164641),
      piece(19.4, 8, 2.14, [17.2, 0.046, 0.18], trim),
      piece(19.4, 8, 0.95, [13, 0.13, 0.17], 0x185853),
      piece(19.4, 8, 0.17, [13, 0.15, 0.14], 0x234d4a),
    );
    signs.push(piece(19.4, 7.875, 2.365, [2.55, 0.41, 1]));
    for (const end of [11.1, 27.7])
      structure.push(piece(end, 9.97, 1.24, [0.16, 2.4, 3.3], 0x24544f));
    for (const s of [12.9, 16.15, 19.4, 22.65, 25.9]) {
      structure.push(piece(s, 8, 0.56, [0.08, 0.93, 0.08], 0x657477));
      if (s !== 19.4) structure.push(piece(s, 8.18, 1.24, [0.1, 2.3, 0.1], 0x516664));
    }
    panels.push({ a: position(12.9, 8), b: position(25.9, 8), low: 0.2, high: 0.92 });
    // Slatted bench, backrest, overhead equipment shelf and open compartments.
    bench.push(piece(19.4, 10.72, 0.505, [12.5, 0.08, 0.53]));
    for (const h of [0.74, 0.93]) cubbies.push(piece(19.4, 11.02, h, [12.5, 0.16, 0.06], 0xaa784c));
    for (let s = 13.4; s < 26; s += 2)
      cubbies.push(piece(s, 10.72, 0.27, [0.09, 0.37, 0.49], 0x4f5a57));
    for (const y of [1.61, 2.05])
      cubbies.push(piece(19.4, 11.24, y, [15.4, 0.055, 0.48], 0xb18d6b));
    for (let s = 11.8; s < 27; s += 0.77)
      cubbies.push(piece(s, 11.24, 1.83, [0.044, 0.42, 0.48], 0x937358));

    const seats = [-4.11, -3.31, -2.5, -1.63, 0.24, 1.05, 1.84, 2.58, 3.36, 4.12];
    for (const offset of seats) {
      const scale = 0.958 + visualNoise(crew.length, 21) * 0.08;
      const body = piece(19.4 + offset, 10.75, 0.097, [scale, scale, scale]);
      const yaw = body.yaw! + (visualNoise(crew.length, 29) - 0.5) * 0.38;
      crew.push({ ...body, yaw });
    }
    // The entrances are open to 12.9 / 25.9. Behind each return, a
    // player can turn down the bench aisle out of sight of the field.
    for (const entry of [12.9, 25.9]) {
      const direction = entry < 19.4 ? 1 : -1;
      const middle = entry + direction * 1.06;
      structure.push(
        piece(middle, 8.17, 1.12, [2.12, 2.06, 0.15], 0x214f4b),
        piece(entry, 8.56, 1.12, [0.125, 2.06, 0.85], 0x1c4340),
        piece(middle, 8.085, 1.96, [2.12, 0.042, 0.04], trim),
      );
      for (let i = 0; i < 4; i++) {
        cubbies.push(
          piece(entry + direction * (0.31 + i * 0.49), 8.075, 1.61, [0.41, 0.4, 0.045], 0x0c2b2a),
        );
      }
    }
    for (const s of [12.15, 26.65]) {
      const rack = s < 19.4 ? 15.65 : 23.15;
      cubbies.push(piece(s, 10.55, 0.31, [0.9, 0.43, 0.7], 0x465958));
      supplies.push(
        piece(s, 10.55, 0.82, [0.245, 0.58, 0.245], 0xca5a27),
        piece(s, 10.55, 1.125, [0.255, 0.061, 0.255], 0xf0eee6),
      );
      for (let i = 0; i < 5; i++)
        supplies.push(
          piece(
            rack + 0.13 * i - 0.25,
            8.73,
            0.505,
            [0.035, 0.82, 0.035],
            i % 2 ? 0xd8ad78 : 0x774f39,
          ),
        );
      cubbies.push(piece(rack, 8.73, 0.53, [0.8, 0.09, 0.21], 0x755339));
    }
  }

  const finish = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  batch(group, "Dugout structure", finish, structure).castShadow = true;
  batch(group, "Dugout deck", materials.concrete, deck);
  batch(group, "Dugout benches", new THREE.MeshStandardMaterial({ color: 0xbd9160 }), bench);
  batch(group, "Equipment storage", finish, cubbies);
  batch(group, "Bats and coolers", finish, supplies, new THREE.CylinderGeometry(1, 1, 1, 10));
  netting(group, "Dugout rail mesh", panels, 0.088, 0.32);
  return createBench(group, crew);
}

function bullpens(group: THREE.Group, materials: StadiumMaterials) {
  const { start, end, edge } = bullpenScreen;
  const strips: Part[] = [],
    mounds: Part[] = [],
    rubbers: Part[] = [],
    plates: Part[] = [],
    rails: Part[] = [];
  const screens: NetPanel[] = [],
    boxes: Part[] = [],
    deck: Part[] = [],
    rings: Part[] = [];
  for (const side of [-1, 1]) {
    const { piece, position } = sideline(side);
    // Field-side chalk and on-deck circles. Keep both dugout entrances open.
    boxes.push(piece(27.43, 4.57, 0.05, [6.1, 0.011, 0.08]));
    for (const s of [24.38, 30.48]) boxes.push(piece(s, 6.095, 0.05, [0.08, 0.011, 3.05]));
    deck.push(piece(7.8, 9.4, 0.034, [1.67, 0.025, 1.67]));
    rings.push(piece(7.8, 9.4, 0.054, [1.46, 0.008, 1.46]));
    // Two long practice lanes per side, set on the grass rather than above
    // the spectator terrace. Each mound faces its own plate toward home.
    for (const offset of [3.3, 5.95]) {
      strips.push(piece(45.7, offset, 0.035, [21.9, 0.046, 2.42]));
      mounds.push(piece(55, offset, 0.153, [1.175, 0.2, 1.175]));
      rubbers.push(piece(55, offset, 0.265, [0.153, 0.024, 0.61]));
      plates.push({
        ...piece(55 - 18.44, offset, 0.067, [0.43, 1, 0.43]),
        yaw: (side * Math.PI) / 4,
      });
    }
    for (const s of [start, end]) {
      screens.push({ a: position(s, edge), b: position(s, 7.21), low: 0.12, high: 2.5 });
      rails.push(piece(s, 4.545, 2.5, [0.055, 0.055, 5.33]));
      for (const offset of [edge, 4.545, 7.21])
        rails.push(piece(s, offset, 1.25, [0.076, 2.5, 0.076]));
    }
    rails.push(
      piece((start + end) / 2, edge, 1.44, [end - start, 0.14, 0.18]),
      piece((start + end) / 2, edge, 0.22, [end - start, 0.42, 0.15]),
    );
    screens.push({ a: position(start, edge), b: position(end, edge), low: 0.4, high: 1.4 });
    for (let i = 1; i < 9; i++)
      rails.push(piece(start + (i * (end - start)) / 9, edge, 0.87, [0.08, 1.12, 0.08]));
  }
  batch(group, "Coach boxes", materials.chalk, boxes);
  batch(group, "On-deck clay", materials.clay, deck, new THREE.CylinderGeometry(1, 1, 1, 36));
  batch(
    group,
    "On-deck chalk",
    materials.chalk,
    rings,
    new THREE.RingGeometry(0.947, 1, 48).rotateX(-Math.PI / 2),
  );
  const lane = new THREE.BoxGeometry();
  const uv = lane.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 10.95, uv.getY(i) * 1.21);
  batch(group, "Bullpen lanes", materials.clay, strips, lane);
  batch(
    group,
    "Bullpen mounds",
    materials.clay,
    mounds,
    new THREE.CylinderGeometry(0.55, 1, 1, 20),
  );
  batch(group, "Bullpen rubbers", materials.chalk, rubbers);
  const plate = new THREE.Shape()
    .moveTo(-0.5, -0.5)
    .lineTo(0.5, -0.5)
    .lineTo(0.5, 0)
    .lineTo(0, 0.5)
    .lineTo(-0.5, 0);
  batch(
    group,
    "Bullpen plates",
    materials.chalk,
    plates,
    new THREE.ShapeGeometry(plate).rotateX(-Math.PI / 2),
  );
  batch(group, "Bullpen rails", materials.wallSeam, rails);
  netting(group, "Bullpen netting", screens, 0.14, 0.25);
}

export function createTeamAreas(group: THREE.Group, materials: StadiumMaterials, signs: Part[]) {
  bullpens(group, materials);
  return dugouts(group, materials, signs);
}
