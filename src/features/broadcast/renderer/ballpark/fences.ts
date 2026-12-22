import { FENCE_HEIGHT } from "@feat/broadcast/field/geometry";
import {
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  type Texture,
} from "three";

import { shade } from "./bowl";
import type { ParkDesign } from "./design";
import {
  BULLPEN,
  DUGOUT,
  dugoutCentre,
  fenceAt,
  HOME_PLATE_U,
  LOW_WALL_HEIGHT,
  offsetPoint,
  stops,
  WALL_LENGTH,
} from "./layout";
import { MeshBuilder, type Point } from "./meshBuilder";
import type { SignSheet } from "./signs";
import { rowPath } from "./stands";
import { pick } from "./variety";

const at = (u: number, out: number, y: number): Point => {
  const [x, z] = offsetPoint(u, out);
  return [x, y, z];
};

const span = (from: number, to: number, out: number, y: number, step = 2.4): Point[] =>
  rowPath(from, to, out, step).map(([x, z]) => [x, y, z]);

/** Padded wall with seams, a cap and an optional home-run line. */
const paddedWall = (
  b: MeshBuilder,
  from: number,
  to: number,
  height: number,
  color: string,
): void => {
  const us = stops(from, to, 2.4);
  for (let i = 1; i < us.length; i++) {
    const [l, r] = [us[i - 1]!, us[i]!];
    const seam = 0.018;
    // Each pad bulges a little, which catches the light along its edges.
    b.quad(
      at(l, 0, 0),
      at(l + seam, -0.09, 0),
      at(l + seam, -0.09, height),
      at(l, 0, height),
      shade(color, 0.6),
    );
    b.quad(
      at(l + seam, -0.09, 0),
      at(r - seam, -0.09, 0),
      at(r - seam, -0.09, height),
      at(l + seam, -0.09, height),
      // Pads get replaced one at a time, so no two are quite the same age.
      shade(color, 0.92 + 0.16 * pick(Math.round(l * 10), 7)),
    );
    b.quad(
      at(r - seam, -0.09, 0),
      at(r, 0, 0),
      at(r, 0, height),
      at(r - seam, -0.09, height),
      shade(color, 0.6),
    );
  }
  b.strip(span(from, to, -0.1, height), span(from, to, 0.34, height), shade(color, 1.25));
  b.strip(
    [...span(from, to, 0.34, 0)].reverse(),
    [...span(from, to, 0.34, height)].reverse(),
    shade(color, 0.8),
  );
};

const sign = (
  b: MeshBuilder,
  sheet: SignSheet,
  index: number,
  u: number,
  width: number,
  y: number,
  height: number,
  out = -0.17,
): void => {
  const [u0, v0, u1, v1] = sheet.rect(index);
  const us = stops(u - width / 2, u + width / 2, 2);
  for (let i = 1; i < us.length; i++) {
    const a = u0 + ((u1 - u0) * (i - 1)) / (us.length - 1);
    const c = u0 + ((u1 - u0) * i) / (us.length - 1);
    b.quad(at(us[i - 1]!, out, y), at(us[i]!, out, y), at(us[i]!, out, y + height), at(us[i - 1]!, out, y + height), "#ffffff", [[a, v0], [c, v0], [c, v1], [a, v1]]); // prettier-ignore
  }
};

/** A tiling grid of thin lines, for netting and chain link. */
const meshTexture = (): DataTexture => {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const line = (x + y) % 16 < 1 || (x - y + size) % 16 < 1;
      data.set([255, 255, 255, line ? 255 : 0], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

export interface Fences {
  group: Group;
  dispose(): void;
}

export const NET_HEIGHT = 9;
/**
 * Metres to either side of the plate where the net hangs without posts, as in real parks. The
 * cable is left out too: the high camera looks right over it, and a lens focused on the plate
 * from there would blur it away.
 */
const OPEN_VIEW = 9;

/** Outfield wall, side walls, backstop, foul poles, netting and advertising. */
export const createFences = (
  design: ParkDesign,
  sheet: SignSheet,
  painted: MeshBuilder,
  metal: MeshBuilder,
): Fences => {
  const line = fenceAt(Math.PI / 4);
  const pens = [
    [fenceAt(BULLPEN.from), fenceAt(BULLPEN.to)],
    [fenceAt(-BULLPEN.to), fenceAt(-BULLPEN.from)],
  ] as const;
  const [rightPen, leftPen] = pens;
  const solid = [
    [0, rightPen[0]],
    [rightPen[1], line + 12],
    [WALL_LENGTH - line - 12, leftPen[0]],
    [leftPen[1], WALL_LENGTH],
  ] as const;
  for (const [a, b] of solid) paddedWall(painted, a, b, FENCE_HEIGHT, design.wall);
  for (const [a, b] of pens) paddedWall(painted, a, b, 1.25, design.wall);
  const homeRun = (a: number, b: number): void => {
    painted.strip(
      span(a, b, -0.108, FENCE_HEIGHT - 0.09),
      span(a, b, -0.108, FENCE_HEIGHT),
      "#e8c22e",
    );
  };
  homeRun(0, line);
  homeRun(WALL_LENGTH - line, WALL_LENGTH);

  // The low wall runs from corner to corner except where the dugouts open onto the field.
  const gaps = ([1, 0] as const).map((team) => dugoutCentre(team));
  const half = DUGOUT.length / 2;
  const low: [number, number][] = [
    [line + 12, gaps[0]! - half],
    [gaps[0]! + half, gaps[1]! - half],
    [gaps[1]! + half, WALL_LENGTH - line - 12],
  ];
  low.forEach(([a, b]) => paddedWall(painted, a, b, LOW_WALL_HEIGHT, design.wall));

  const boards = new MeshBuilder();
  let n = 0;
  const next = (): number => n++ % sheet.count;
  for (const angle of [-0.71, -0.36, -0.26, 0.26, 0.36, 0.71]) {
    sign(boards, sheet, next(), fenceAt(angle), 8.4, 0.35, 1.75);
  }
  // Two rotating boards behind the plate, right where the pitching camera looks.
  for (const offset of [-7.2, -2.4, 2.4, 7.2]) {
    sign(boards, sheet, next(), HOME_PLATE_U + offset, 4.6, 0.12, 0.86);
  }
  for (const team of [0, 1] as const) {
    for (const k of [22, 34, 46]) {
      sign(boards, sheet, next(), dugoutCentre(team) + (team === 1 ? -k : k), 5.6, 0.12, 0.84);
    }
  }

  for (const side of [-1, 1]) {
    const x = side * Math.SQRT1_2 * Math.hypot(...offsetPoint(line, 0));
    const pole: Point = [x, 0, -Math.abs(x)];
    metal.beam(pole, [pole[0], 24, pole[2]], 0.18, "#f0c419");
    for (let y = 3; y < 23.5; y += 0.55) {
      metal.beam(
        [pole[0], y, pole[2]],
        [pole[0] - side * 0.42, y, pole[2] - 0.42],
        0.035,
        "#f0c419",
      );
    }
    metal.beam(
      [x - side * 0.42, 3, pole[2] - 0.42],
      [x - side * 0.42, 23.5, pole[2] - 0.42],
      0.05,
      "#f0c419",
    );
  }

  const texture = meshTexture();
  const group = new Group();
  const boardMaterial = new MeshStandardMaterial({
    map: sheet.texture,
    roughness: 0.55,
    vertexColors: true,
  });
  const boardMesh = new Mesh(boards.build(), boardMaterial);
  boardMesh.receiveShadow = true;

  const netting = new MeshBuilder();
  const from = gaps[0]! - half - 6;
  const to = gaps[1]! + half + 6;
  const cell = 1 / 0.2;
  netting.strip(
    span(from, to, 0.12, LOW_WALL_HEIGHT, 3),
    span(from, to, 0.12, NET_HEIGHT, 3),
    "#ffffff",
    [cell, (NET_HEIGHT - LOW_WALL_HEIGHT) * cell],
  );
  const net = new Mesh(netting.build(), sheer(texture, "#15181a", 0.16));
  const link = new MeshBuilder();
  for (const [a, b] of pens) {
    link.strip(span(a, b, 0, 1.25), span(a, b, 0, FENCE_HEIGHT), "#ffffff", [4, 5.4]);
  }
  const fence = new Mesh(link.build(), sheer(texture, "#4c5a52", 0.85));
  for (const [a, b] of [
    [from, HOME_PLATE_U - OPEN_VIEW],
    [HOME_PLATE_U + OPEN_VIEW, to],
  ] as const) {
    for (const u of stops(a, b, 9))
      metal.beam(at(u, 0.2, 0), at(u, 0.2, NET_HEIGHT), 0.07, "#24292b");
    const rope = span(a, b, 0.2, NET_HEIGHT, 3);
    rope.slice(1).forEach((p, i) => metal.beam(rope[i]!, p, 0.012, "#24292b"));
  }
  for (const [a, b] of pens) {
    const top = span(a, b, 0, FENCE_HEIGHT);
    top.slice(1).forEach((p, i) => metal.beam(top[i]!, p, 0.07, "#e8c22e"));
    top.forEach((p) => metal.beam([p[0], 1.2, p[2]], p, 0.06, design.steel));
  }
  net.renderOrder = 5;
  group.add(boardMesh, net, fence);
  return {
    group,
    dispose: () => {
      for (const mesh of [boardMesh, net, fence]) {
        mesh.geometry.dispose();
        (mesh.material as MeshStandardMaterial).dispose();
      }
      texture.dispose();
    },
  };
};

const sheer = (map: Texture, color: string, opacity: number): MeshStandardMaterial =>
  new MeshStandardMaterial({
    map,
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    roughness: 0.9,
  });
