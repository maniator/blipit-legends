import * as THREE from "three";

import { point } from "./geometry";
import { type StadiumMaterials, visualNoise } from "./materials";
import type { SpectatorPart } from "./spectators";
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

function dugouts(
  group: THREE.Group,
  materials: StadiumMaterials,
  parts: SpectatorPart[],
  signs: Part[],
) {
  const structure: Part[] = [],
    bench: Part[] = [],
    cubbies: Part[] = [],
    supplies: Part[] = [],
    deck: Part[] = [];
  const crew: Part[] = [],
    caps: Part[] = [],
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

    // Reuse the park's seated meshes. Neutral home whites and road greys keep
    // these background players independent of a game's changing lineup.
    const seats = parts.length
      ? [-5.65, -4.83, -3.46, -2.54, -1.59, 0.9, 1.71, 3.45, 4.45, 5.4]
      : [];
    for (const offset of seats) {
      const scale = 0.958 + visualNoise(crew.length, 21) * 0.08;
      const body = piece(19.4 + offset, 10.75, 0.097, [scale, scale, scale]);
      const yaw = body.yaw! + (visualNoise(crew.length, 29) - 0.5) * 0.38;
      crew.push({ ...body, yaw });
      const [x, y, z] = body.at;
      const tint = 0x224847;
      caps.push({ size: [0.093, 0.1, 0.103], at: [x, y + 1.29 * scale, z], yaw, tint });
      cubbies.push({
        size: [0.157, 0.017, 0.102],
        at: [x + 0.106 * Math.sin(yaw), y + 1.259 * scale, z + 0.106 * Math.cos(yaw)],
        yaw,
        tint,
      });
    }
    for (const s of [12.15, 26.65]) {
      cubbies.push(piece(s, 10.55, 0.31, [0.9, 0.43, 0.7], 0x465958));
      supplies.push(
        piece(s, 10.55, 0.82, [0.245, 0.58, 0.245], 0xca5a27),
        piece(s, 10.55, 1.125, [0.255, 0.061, 0.255], 0xf0eee6),
      );
      for (let i = 0; i < 5; i++)
        supplies.push(
          piece(
            s + 0.13 * i - 0.25,
            9.67,
            0.505,
            [0.035, 0.82, 0.035],
            i % 2 ? 0xd8ad78 : 0x774f39,
          ),
        );
      cubbies.push(piece(s, 9.67, 0.53, [0.8, 0.09, 0.21], 0x755339));
    }
  }

  const finish = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  batch(group, "Dugout structure", finish, structure).castShadow = true;
  batch(group, "Dugout deck", materials.concrete, deck);
  batch(group, "Dugout benches", new THREE.MeshStandardMaterial({ color: 0xbd9160 }), bench);
  batch(group, "Equipment storage", finish, cubbies);
  batch(group, "Bats and coolers", finish, supplies, new THREE.CylinderGeometry(1, 1, 1, 10));
  netting(group, "Dugout rail mesh", panels, 0.088, 0.32);
  if (parts.length) {
    batch(group, "Dugout caps", finish, caps, new THREE.SphereGeometry(1, 9, 5));
    for (const [index, part] of parts.entries()) {
      const uniform = part.geometry.name === "SpectatorUniform";
      const team = crew.map((pose, i) => ({
        ...pose,
        tint: uniform
          ? pose.at[0] < 0
            ? 0xf1eada
            : 0xc1c8ce
          : part.palette[Math.floor(visualNoise(i, 72 + index) * part.palette.length)],
      }));
      batch(
        group,
        uniform ? "Dugout uniforms" : "Dugout crew " + index,
        finish,
        team,
        part.geometry,
      );
    }
  }
}

function bullpens(group: THREE.Group, materials: StadiumMaterials) {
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
    for (const s of [33.9, 57.05]) {
      screens.push({ a: position(s, 1.88), b: position(s, 7.21), low: 0.12, high: 2.5 });
      rails.push(piece(s, 4.545, 2.5, [0.055, 0.055, 5.33]));
      for (const offset of [1.88, 4.545, 7.21])
        rails.push(piece(s, offset, 1.25, [0.076, 2.5, 0.076]));
    }
    rails.push(
      piece(45.475, 1.88, 1.44, [23.15, 0.14, 0.18]),
      piece(45.475, 1.88, 0.22, [23.15, 0.42, 0.15]),
    );
    screens.push({ a: position(33.9, 1.88), b: position(57.05, 1.88), low: 0.4, high: 1.4 });
    for (let i = 1; i < 9; i++)
      rails.push(piece(33.9 + (i * 23.15) / 9, 1.88, 0.87, [0.08, 1.12, 0.08]));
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

export function createTeamAreas(
  group: THREE.Group,
  materials: StadiumMaterials,
  parts: SpectatorPart[],
  signs: Part[],
) {
  dugouts(group, materials, parts, signs);
  bullpens(group, materials);
}
