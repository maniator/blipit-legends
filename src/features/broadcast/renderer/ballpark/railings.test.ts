import { PEN, penPoint } from "@feat/broadcast/field/bullpen";
import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { CanvasTexture } from "three";
import {
  Box3,
  type BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Sphere,
  Texture,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";

import { eyeAt, FAVORITE_SEATS, seatFor } from "../seat/seats";
import { buildBowl } from "./bowl";
import { designFor } from "./design";
import { buildDugouts } from "./dugouts";
import { createFences } from "./fences";
import { BULLPEN, fenceAt, offsetPoint, wallAt } from "./layout";
import { MeshBuilder } from "./meshBuilder";
import { buildRailings } from "./railings";
import { buildSeats, rowPath, SECTIONS } from "./stands";

const home = { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" };
const away = { ...home, home: false, abbreviation: "HAR" };
const design = designFor("x", home);
const material = new MeshBasicMaterial({ side: DoubleSide });
/** The structure in blocks a few metres wide, so that a ray only tries what is near it. */
const solid = (builder: MeshBuilder): Mesh[] => {
  const whole = builder.build();
  const { position } = whole.attributes;
  const index = whole.index!.array;
  const blocks = new Map<string, { corners: number[]; box: Box3 }>();
  const point = new Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i]!, index[i + 1]!, index[i + 2]!];
    const key = [0, 2]
      .map((axis) => Math.floor(position!.getComponent(corners[0]!, axis) / 6))
      .join();
    const block = blocks.get(key) ?? { corners: [], box: new Box3() };
    blocks.set(key, block);
    for (const corner of corners) block.box.expandByPoint(point.fromBufferAttribute(position as BufferAttribute, corner)); // prettier-ignore
    block.corners.push(...corners);
  }
  return [...blocks.values()].map(({ corners, box }) => {
    const part = new BufferGeometry();
    part.setAttribute("position", position!);
    part.setIndex(corners);
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new Sphere());
    return new Mesh(part, material);
  });
};

const railBuilder = new MeshBuilder();
buildRailings(railBuilder, design);
const rails = solid(railBuilder);

const built = {
  masonry: new MeshBuilder(),
  painted: new MeshBuilder(),
  metal: new MeshBuilder(),
  glow: new MeshBuilder(),
};
buildBowl(built, design);
buildDugouts([away, home], built, design);
const sheet = {
  texture: new Texture() as CanvasTexture,
  rect: () => [0, 0, 1, 1] as const,
  count: 4,
  parkName: 0,
};
const fences = createFences(design, sheet, built.painted, built.metal);
fences.group.updateMatrixWorld(true);
const park = [...solid(built.masonry), ...solid(built.painted)];

/** Metres to the first thing hit, or Infinity. */
const reach = (from: Vec3, toward: Vec3, far: number, things: Mesh[]): number => {
  const ray = new Raycaster(new Vector3(...from), new Vector3(...toward).normalize(), 0, far);
  return ray.intersectObjects(things, false)[0]?.distance ?? Infinity;
};

describe("railings", () => {
  const ACROSS = Array.from({ length: 7 }, (_, i) => i * 0.025);

  /** An edge is safe with a rail on it, a wall or the net before it, or a small step beyond it. */
  const unsafe = (edge: Vec3, away: readonly [number, number], y: number): boolean => {
    const [x, , z] = edge;
    const railAbove = ACROSS.some(
      (by) =>
        reach([x + away[0] * by, y + 1.7, z + away[1] * by], [0, -1, 0], 1.1, rails) < Infinity,
    );
    if (railAbove) return false;
    const inside: Vec3 = [x - away[0] * 0.3, y + 0.9, z - away[1] * 0.3];
    const net = fences.group.children as Mesh[];
    if (reach(inside, [away[0], 0, away[1]], 1.6, [...park, ...net]) < Infinity) return false;
    const drop = reach([x + away[0] * 0.9, y + 0.2, z + away[1] * 0.9], [0, -1, 0], 40, park) - 0.2;
    // Bare ground is not part of the stands.
    return Math.min(drop, y) > 0.55;
  };

  it("leaves no edge open along the front of any section", () => {
    const open: string[] = [];
    for (const { id, from, to, rows } of SECTIONS) {
      const first = rows[0]!;
      // The concrete runs straight between these points, however the wall curves.
      const edge = rowPath(from, to, first.out, 3);
      edge.slice(1).forEach(([bx, bz], i) => {
        const [ax, az] = edge[i]!;
        const length = Math.hypot(bx - ax, bz - az);
        const toField = [(bz - az) / -length, (bx - ax) / length] as const;
        for (const t of [0.12, 0.5, 0.88]) {
          const spot: Vec3 = [ax + (bx - ax) * t, first.y, az + (bz - az) * t];
          if (unsafe(spot, toField, first.y)) open.push(`${id} at ${i + t}`);
        }
      });
    }
    expect(open).toEqual([]);
  }, 30_000);

  it("stands every front rail on the edge of the concrete", () => {
    for (const { id, from, to, rows } of SECTIONS) {
      const { out, y } = rows[0]!;
      const edge = rowPath(from, to, out - 0.06, 3);
      edge.slice(1, -1).forEach(([x, z], i) => {
        if (reach([x, y + 1.7, z], [0, -1, 0], 1.1, rails) === Infinity) return;
        const { nx, nz } = wallAt(from + ((to - from) * (i + 1)) / (edge.length - 1));
        const post = reach([x - nx * 0.2, y + 0.1, z - nz * 0.2], [nx, 0, nz], 0.3, rails);
        expect(post, `post ${i} of section ${id}`).toBeLessThan(0.3);
      });
    }
  });

  /** Reported from a seat in left field: rows that ended at a bare step over a long drop. */
  it("leaves no edge open at the side of any section", () => {
    const open: string[] = [];
    for (const { id, from, to, rows, tier } of SECTIONS) {
      for (const [end, u, turn] of [
        ["first", from, -1],
        ["last", to, 1],
      ] as const) {
        const { nx, nz } = wallAt(u);
        for (const row of rows) {
          for (const share of [0.3, 0.7]) {
            const [x, z] = offsetPoint(u, row.out + tier.tread * share);
            if (unsafe([x, row.y, z], [-nz * turn, nx * turn], row.y))
              open.push(`${id}, ${end} side, row ${row.index}`);
          }
        }
      }
    }
    expect(open).toEqual([]);
    // A slow machine takes twice as long as usual, just over 30 seconds.
  }, 120_000);

  const sees = (eye: Vec3, spot: Vec3): boolean => {
    const toward = new Vector3(...spot).sub(new Vector3(...eye));
    return reach(eye, [toward.x, toward.y, toward.z], toward.length(), rails) === Infinity;
  };
  const PLAYS: readonly Vec3[] = [
    [0, 0, 0],
    [0, 1.7, 0],
    [0, 0.3, -18.4],
    [19.4, 0, -19.4],
    [0, 0, -38.8],
    [-19.4, 0, -19.4],
    [0, 1, -85],
    [55, 1, -60],
    [-55, 1, -60],
  ];

  it("keeps the whole field in view from the favorite seats", () => {
    for (const { label, seat } of FAVORITE_SEATS)
      for (const spot of PLAYS)
        expect(sees(eyeAt(seatFor(seat)), spot), `${label} to ${spot.join()}`).toBe(true);
  });

  it("hides hardly anything from any other seat, front rows included", () => {
    const seats = buildSeats();
    const front = seats.filter(({ section, row }) => row === SECTIONS[section]!.rows[0]!.index);
    for (const some of [
      front.filter((_, i) => i % 5 === 0),
      seats.filter((_, i) => i % 41 === 0),
    ]) {
      const lines = some.flatMap((seat) => PLAYS.map((spot) => sees(eyeAt(seat), spot)));
      expect(lines.filter((clear) => !clear).length / lines.length).toBeLessThan(0.01);
    }
  }, 30_000);

  it("lets the front row behind a bullpen look down on its mounds", () => {
    const middle = fenceAt(-(BULLPEN.from + BULLPEN.to) / 2);
    const behind = SECTIONS.filter(
      ({ from, to, rows }) => from < middle && to > middle && rows[0]!.out > BULLPEN.depth,
    );
    const seats = buildSeats().filter(
      (seat) => seat.row === 0 && behind.some(({ id }) => id === seat.section),
    );
    expect(seats.length).toBeGreaterThan(10);
    const hidden = seats.flatMap((seat) =>
      PEN.lanes
        .map((out) => penPoint(0, { along: PEN.rubber, out }))
        .filter(([x, z]) => !sees(eyeAt(seat), [x, 1, z])),
    );
    expect(hidden).toEqual([]);
  });

  it("stays light enough for a phone", () => {
    expect(railBuilder.build().index!.count / 3).toBeLessThan(33_000);
  });
});
