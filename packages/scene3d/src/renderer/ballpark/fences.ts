import {
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  type Texture,
} from "three";

import { penEnds, penGate } from "../../field/bullpen";
import { FENCE_HEIGHT } from "../../field/geometry";
import { shade } from "./bowl";
import type { ParkDesign } from "./design";
import type { HouseSign } from "./houseSigns";
import {
  DUGOUT,
  dugoutCentre,
  fenceAt,
  HOME_PLATE_U,
  LOW_WALL_HEIGHT,
  NET,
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
  tint = "#ffffff",
): void => {
  const [u0, v0, u1, v1] = sheet.rect(index);
  const us = stops(u - width / 2, u + width / 2, 2);
  for (let i = 1; i < us.length; i++) {
    const a = u0 + ((u1 - u0) * (i - 1)) / (us.length - 1);
    const c = u0 + ((u1 - u0) * i) / (us.length - 1);
    b.quad(at(us[i - 1]!, out, y), at(us[i]!, out, y), at(us[i]!, out, y + height), at(us[i - 1]!, out, y + height), tint, [[a, v0], [c, v0], [c, v1], [a, v1]]); // prettier-ignore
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
  /** Swings a bullpen's gate: 0 is shut, 1 is wide open. */
  openGate(team: 0 | 1, share: number): void;
  /** Turns the board behind the plate to its sign for this half inning, counted from 0. */
  turnSign(half: number): void;
  dispose(): void;
}

/** Height of the padding in front of the bullpens; chain link goes on from there. */
const PEN_WALL = 1.25;
const LINKS: readonly [number, number] = [4, 5.4];
/** How far a gate swings, into the pen and out of the way. */
const WIDE_OPEN = 1.75;

/** The gate that relievers come out of, hung on its hinge and looking like the wall beside it. */
const createGate = (
  team: 0 | 1,
  design: ParkDesign,
  chain: Material,
): { group: Group; open(share: number): void; dispose(): void } => {
  const { hinge, latch } = penGate(team);
  const [hx, hz] = offsetPoint(hinge, 0);
  const [lx, lz] = offsetPoint(latch, 0);
  const width = Math.hypot(lx - hx, lz - hz) - 0.04;
  // Drawn along x from the hinge, with the field on the side of negative z.
  const group = new Group();
  group.position.set(hx, 0, hz);
  const shut = Math.atan2(-(lz - hz), lx - hx);
  const leaf = new MeshBuilder();
  const link = new MeshBuilder();
  leaf.box([width / 2, 0.06, 0], [width / 2, (PEN_WALL - 0.06) / 2, 0.06], 0, design.wall);
  const [low, high] = [PEN_WALL, FENCE_HEIGHT - 0.08];
  for (const x of [0.03, width - 0.03]) leaf.beam([x, low, 0], [x, high, 0], 0.05, design.steel);
  leaf.beam([0, high, 0], [width, high, 0], 0.05, design.steel);
  leaf.box([width - 0.16, 1.02, 0], [0.09, 0.02, 0.09], 0, "#b9bcbc");
  link.strip([[0, low, 0], [width, low, 0]], [[0, high, 0], [width, high, 0]], "#ffffff", LINKS); // prettier-ignore
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const meshes = [new Mesh(leaf.build(), paint), new Mesh(link.build(), chain)];
  meshes[0]!.castShadow = true;
  meshes[0]!.receiveShadow = true;
  group.add(...meshes);
  const open = (share: number): void => {
    // The two pens are mirror images, so their gates turn opposite ways.
    group.rotation.y = shut + (team === 1 ? 1 : -1) * WIDE_OPEN * share;
  };
  open(0);
  return {
    group,
    open,
    dispose: () => {
      meshes.forEach((mesh) => mesh.geometry.dispose());
      paint.dispose();
    },
  };
};

export const NET_HEIGHT = 9;
/**
 * Metres to either side of the plate where the net hangs without posts, as in real parks. The
 * cable is left out too: the high camera looks right over it, and a lens focused on the plate
 * from there would blur it away.
 */
const OPEN_VIEW = 9;

/**
 * The board behind the plate that the pitching camera has in the middle of its picture. It turns.
 * It is narrower than the ones beside it, so that an upright phone shows it whole too: its words
 * can sit in its middle and still be read there.
 */
const PITCHING_VIEW = { offset: -1.95, width: 3.7 };
/** The boards beside it, with about the same gap everywhere. */
const BESIDE_PLATE = { offsets: [-6.3, 2.4, 7.2], width: 4.6 };

/** The rest take turns in the places between Verticopolis's: this many half innings make a round. */
const ROUND = 5;
const VERTICOPOLIS_TURNS: readonly number[] = [0, 2];

/** Which of `others` has the board in a half inning, or null for Verticopolis, the most frequent. */
export const signTurn = (half: number, others: number): number | null => {
  const [round, place] = [Math.floor(half / ROUND), half % ROUND];
  if (VERTICOPOLIS_TURNS.includes(place)) return null;
  const before = VERTICOPOLIS_TURNS.filter((turn) => turn < place).length;
  return (round * (ROUND - VERTICOPOLIS_TURNS.length) + place - before) % others;
};

/** One board with a sign for each turn, all but one of them hidden. */
const turningBoard = (
  sheet: SignSheet,
  beside: readonly number[],
  seed: number,
  material: Material,
): { group: Group; turn(half: number): void; dispose(): void } => {
  const hang = (index: number, tint: string): Mesh => {
    const board = new MeshBuilder();
    sign(
      board,
      sheet,
      index,
      HOME_PLATE_U + PITCHING_VIEW.offset,
      PITCHING_VIEW.width,
      0.12,
      0.86,
      -0.17,
      tint,
    );
    const mesh = new Mesh(board.build(), material);
    mesh.receiveShadow = true;
    return mesh;
  };
  const main = hang(sheet.house("verticopolisPlate"), "#ffffff");
  const own = (["gumlarkPlate", "yourAdPlate"] as const).map((name) =>
    hang(sheet.house(name), "#ffffff"),
  );
  // The same name twice side by side would look like a mistake. Their light letters are dimmed.
  const sponsors = sheet.calm
    .filter((index) => !beside.includes(index))
    .slice(0, 2)
    .map((index) => hang(index, "#c4c4c4"));
  const others = [...own, ...sponsors]
    .map((mesh, i) => ({ mesh, order: pick(seed, i, 41) }))
    .sort((a, b) => a.order - b.order)
    .map(({ mesh }) => mesh);
  const all = [main, ...others];
  const turn = (half: number): void => {
    const other = signTurn(half, others.length);
    const shown = other === null ? main : others[other];
    for (const mesh of all) mesh.visible = mesh === shown;
  };
  turn(0);
  const group = new Group();
  group.add(...all);
  return { group, turn, dispose: () => all.forEach((mesh) => mesh.geometry.dispose()) };
};

/** Outfield wall, side walls, backstop, foul poles, netting and advertising. */
export const createFences = (
  design: ParkDesign,
  sheet: SignSheet,
  painted: MeshBuilder,
  metal: MeshBuilder,
): Fences => {
  const line = fenceAt(Math.PI / 4);
  const [leftPen, rightPen] = [penEnds(0), penEnds(1)];
  /** The low wall in front of each pen, on both sides of its gate. */
  const pens = ([0, 1] as const).flatMap((team) => {
    const [a, b] = penEnds(team);
    const { hinge, latch } = penGate(team);
    return [
      [a, Math.min(hinge, latch)],
      [Math.max(hinge, latch), b],
    ] as const;
  });
  const solid = [
    [0, rightPen[0]],
    [rightPen[1], line + 12],
    [WALL_LENGTH - line - 12, leftPen[0]],
    [leftPen[1], WALL_LENGTH],
  ] as const;
  for (const [a, b] of solid) paddedWall(painted, a, b, FENCE_HEIGHT, design.wall);
  for (const [a, b] of pens) paddedWall(painted, a, b, PEN_WALL, design.wall);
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
  /** The next sponsor in this park's order, except where the studio has its own sign. */
  const next = (own?: HouseSign): number => (own ? sheet.house(own) : n++ % sheet.count);
  // From the left-field corner to the right-field one. The corners are rarely in the picture, and
  // the score bug covers the left one, so the studio's offer hangs in the power alley.
  const wall: readonly (readonly [angle: number, own?: HouseSign])[] = [
    [-0.71],
    [-0.36, "verticopolis"],
    [-0.26],
    [0.26, "gumlark"],
    [0.36, "yourAd"],
    [0.71, "verticopolis"],
  ];
  for (const [angle, own] of wall) {
    sign(boards, sheet, next(own), fenceAt(angle), 8.4, 0.35, 1.75);
  }
  const besidePlate: number[] = [];
  for (const offset of BESIDE_PLATE.offsets) {
    besidePlate.push(next());
    sign(boards, sheet, besidePlate.at(-1)!, HOME_PLATE_U + offset, BESIDE_PLATE.width, 0.12, 0.86);
  }
  for (const team of [0, 1] as const) {
    for (const k of [22, 34, 46]) {
      // Beside the home dugout, where the high camera sees it.
      const own = team === 1 && k === 22 ? "gumlarkSide" : undefined;
      sign(boards, sheet, next(own), dugoutCentre(team) + (team === 1 ? -k : k), 5.6, 0.12, 0.84);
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
  const turning = turningBoard(sheet, besidePlate, design.seed, boardMaterial);

  const netting = new MeshBuilder();
  const { from, to } = NET;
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
    link.strip(span(a, b, 0, PEN_WALL), span(a, b, 0, FENCE_HEIGHT), "#ffffff", LINKS);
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
  for (const [a, b] of [leftPen, rightPen]) {
    const top = span(a, b, 0, FENCE_HEIGHT);
    top.slice(1).forEach((p, i) => metal.beam(top[i]!, p, 0.07, "#e8c22e"));
  }
  for (const [a, b] of pens)
    for (const p of span(a, b, 0, FENCE_HEIGHT))
      metal.beam([p[0], PEN_WALL - 0.05, p[2]], p, 0.06, design.steel);
  const gates = ([0, 1] as const).map((team) => createGate(team, design, fence.material));
  net.renderOrder = 5;
  group.add(boardMesh, turning.group, net, fence, ...gates.map((gate) => gate.group));
  return {
    group,
    openGate: (team, share) => gates[team]!.open(share),
    turnSign: turning.turn,
    dispose: () => {
      turning.dispose();
      gates.forEach((gate) => gate.dispose());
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
