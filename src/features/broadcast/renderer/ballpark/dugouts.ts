import { RUBBER_DISTANCE } from "@feat/broadcast/field/geometry";

import type { TeamLook } from "../types";
import { shade } from "./bowl";
import type { ParkDesign } from "./design";
import { BULLPEN, DUGOUT, dugoutCentre, fenceAt, offsetPoint, stops, wallAt } from "./layout";
import type { MeshBuilder, Point } from "./meshBuilder";
import { rowPath } from "./stands";
import { choose, pick, seedOf } from "./variety";

/** Field-level dugouts with benches, racks and railings, and the two bullpens. */

interface Parts {
  masonry: MeshBuilder;
  painted: MeshBuilder;
  metal: MeshBuilder;
  glow: MeshBuilder;
}

const at = (u: number, out: number, y: number): Point => {
  const [x, z] = offsetPoint(u, out);
  return [x, y, z];
};
const path = (from: number, to: number, out: number, y: number): Point[] =>
  rowPath(from, to, out, 2.4).map(([x, z]) => [x, y, z]);

const facing = (u: number): number => {
  const w = wallAt(u);
  return Math.atan2(-w.nx, -w.nz);
};

const HELMET = [[0.115, 0], [0.13, 0.06], [0.125, 0.12], [0.09, 0.18], [0.03, 0.205], [0, 0.205]] as const; // prettier-ignore

/** Half a season of clutter for one stretch of bench: helmets, gloves, bags, towels and bottles. */
const stow = (mid: number, back: number, yaw: number, look: TeamLook, parts: Parts): void => {
  const { painted } = parts;
  const p = (channel: number): number => pick(seedOf(look.abbreviation), Math.round(mid * 10), channel); // prettier-ignore
  [-0.55, -0.18, 0.2, 0.56].forEach((x, i) => {
    const spot = mid + x + (p(i) - 0.5) * 0.12;
    const shelf = back - 0.17;
    if (p(i + 10) < 0.7) painted.turned(at(spot, shelf, 1.49), HELMET, look.primary);
    else painted.box(at(spot, shelf, 1.49), [0.13, 0.07, 0.1], yaw + p(i), "#6b4427");
    if (p(i + 20) < 0.5)
      painted.box(
        at(spot, shelf, 1.84),
        [0.14, 0.05 + p(i + 30) * 0.08, 0.12],
        yaw,
        choose(["#e6e4de", "#2a2d31", look.secondary, "#8f9296"], p(i + 40)),
      );
  });
  if (p(50) < 0.6) {
    // An equipment bag on the floor, slumped against the bench.
    const spot = at(mid + (p(51) - 0.5) * 0.7, back - 0.98, 0.012);
    painted.box(spot, [0.38, 0.13, 0.15], yaw + (p(52) - 0.5) * 0.5, "#1c1e22");
    painted.box([spot[0], 0.27, spot[2]], [0.3, 0.02, 0.1], yaw + (p(52) - 0.5) * 0.5, look.primary); // prettier-ignore
  }
  if (p(53) < 0.55)
    painted.box(at(mid + p(54) - 0.5, back - 0.37, 0.7), [0.16, 0.12, 0.035], yaw, "#dcdad4");
  for (let i = 0; i < 3; i++)
    if (p(60 + i) < 0.6)
      painted.turned(
        at(mid + (p(63 + i) - 0.5) * 1.4, back - 1.05 + p(66 + i) * 0.2, 0.012),
        [[0.033, 0], [0.033, 0.15], [0.012, 0.19], [0.012, 0.22], [0, 0.22]], // prettier-ignore
        choose(["#c9d7de", "#d9642c", "#9fb7c4"], p(69 + i)),
        6,
      );
};

/** Two big drink coolers on a table, with stacks of paper cups. */
const drinks = (u: number, out: number, { painted, metal }: Parts): void => {
  painted.box(at(u, out, 0.7), [0.55, 0.02, 0.27], facing(u), "#d3d0c8");
  for (const side of [-0.48, 0.48])
    metal.box(at(u + side, out, 0), [0.025, 0.35, 0.22], facing(u), "#3a3f41");
  for (const side of [-0.27, 0.2]) {
    const base = at(u + side, out, 0.74);
    painted.turned(base, [[0.17, 0], [0.19, 0.08], [0.19, 0.42]], "#d96a1e", 12); // prettier-ignore
    painted.turned([base[0], 1.16, base[2]], [[0.2, 0], [0.2, 0.06], [0.05, 0.09], [0, 0.09]], "#ecebe6", 12); // prettier-ignore
  }
  for (const side of [0.42, 0.49])
    painted.turned(at(u + side, out - 0.12, 0.74), [[0.03, 0], [0.04, 0.3], [0, 0.3]], "#efeeea", 8); // prettier-ignore
};

/** The way to the clubhouse at either end of the back wall: people walk into the dark and are gone. */
const DOORWAY = { fromEnd: 0.47, width: 0.84, height: 2.12 } as const;
const doorway = (u: number, { masonry, painted }: Parts, design: ParkDesign): void => {
  const out = DUGOUT.back - 0.06;
  const [a, b] = [u - DOORWAY.width / 2, u + DOORWAY.width / 2];
  masonry.strip(path(a, b, out, 0.013), path(a, b, out, DOORWAY.height), "#08090a");
  painted.box(at(u, out, DOORWAY.height), [DOORWAY.width / 2, 0.05, 0.03], facing(u), design.steel);
  for (const side of [a, b])
    painted.box(at(side, out, 0), [0.03, DOORWAY.height / 2, 0.03], facing(side), design.steel);
};

const dugout = (team: 0 | 1, look: TeamLook, parts: Parts, design: ParkDesign): void => {
  const centre = dugoutCentre(team);
  const from = centre - DUGOUT.length / 2;
  const to = centre + DUGOUT.length / 2;
  const { front, back, roof } = DUGOUT;
  const { masonry, painted, metal, glow } = parts;
  masonry.strip(path(from, to, front, 0.012), path(from, to, back, 0.012), "#5b5e5c");
  masonry.strip(path(from, to, back, 0), path(from, to, back, roof), "#4b5257");
  // Padding along the back, in the club colour.
  painted.strip(
    path(from, to, back - 0.04, 0.5),
    path(from, to, back - 0.04, 1.2),
    shade(look.primary, 0.6),
  );
  for (const u of [from + DOORWAY.fromEnd, to - DOORWAY.fromEnd]) doorway(u, parts, design);
  masonry.quad(
    at(from, front, 0),
    at(from, back, 0),
    at(from, back, roof),
    at(from, front, roof),
    "#7d7a73",
  );
  masonry.quad(
    at(to, back, 0),
    at(to, front, 0),
    at(to, front, roof),
    at(to, back, roof),
    "#7d7a73",
  );
  // Roof, painted fascia with the team colour, and the outer end walls.
  painted.strip(
    path(from, to, front - 0.35, roof + 0.32),
    path(from, to, back + 1, roof + 0.44),
    design.steel,
  );
  painted.strip(
    path(from, to, front - 0.35, roof),
    path(from, to, front - 0.35, roof + 0.32),
    look.primary,
  );
  masonry.strip(
    [...path(from, to, front - 0.35, roof)].reverse(),
    [...path(from, to, back, roof)].reverse(),
    "#8d8b85",
  );
  for (const [u, flip] of [
    [from, true],
    [to, false],
  ] as const) {
    // prettier-ignore
    const a = at(u, front - 0.35, 0);
    const b = at(u, back + 1, 0);
    const c = at(u, back + 1, roof + 0.44);
    const d = at(u, front - 0.35, roof + 0.32);
    if (flip) painted.quad(b, a, d, c, design.steel);
    else painted.quad(a, b, c, d, design.steel);
  }
  // Bench with a back, cubbies above it, and a bat rack by the steps.
  const yawAt = facing;
  for (const u of stops(from + 2.2, to - 3.2, 1.6).slice(0, -1)) {
    const mid = u + 0.75;
    painted.box(at(mid, back - 0.62, 0.4), [0.8, 0.03, 0.2], yawAt(mid), "#9b7148");
    painted.box(at(mid, back - 0.36, 0.55), [0.8, 0.17, 0.02], yawAt(mid), "#9b7148");
    metal.box(at(mid, back - 0.6, 0), [0.04, 0.2, 0.18], yawAt(mid), "#3a3f41");
    painted.box(at(mid, back - 0.16, 1.45), [0.78, 0.02, 0.16], yawAt(mid), "#d8d5cc");
    painted.box(at(mid, back - 0.16, 1.8), [0.78, 0.02, 0.16], yawAt(mid), "#d8d5cc");
    stow(mid, back, yawAt(mid), look, parts);
    glow.box(at(mid, 0.4, roof - 0.07), [0.55, 0.02, 0.07], yawAt(mid), "#ffeccb");
  }
  const rack = to - 1.7;
  painted.box(at(rack, back - 0.3, 0.9), [0.8, 0.03, 0.2], yawAt(rack), "#7a5636");
  for (let i = -5; i <= 5; i++) {
    metal.beam(
      at(rack + i * 0.13, back - 0.45, 0.05),
      at(rack + i * 0.13, back - 0.2, 0.95),
      0.05,
      i % 3 ? "#c89a5b" : "#2a211b",
    );
  }
  drinks(from + 1.5, back - 0.45, parts);
  drinks(to - 3.1, back - 0.4, parts);
  // Padded rail with openings at both ends for players to pass through.
  const rail = [...stops(from + 2.6, to - 2.6, 1.9)];
  rail.forEach((u, i) => {
    metal.beam(at(u, front, 0), at(u, front, 1.02), 0.06, design.steel);
    const next = rail[i + 1];
    if (next === undefined) return;
    metal.beam(at(u, front, 0.5), at(next, front, 0.5), 0.04, design.steel);
    metal.beam(at(u, front, 1.02), at(next, front, 1.02), 0.13, shade(look.primary, 0.5));
    // Chain guards the players from foul balls.
    for (let k = 1; k < 9; k++)
      metal.beam(
        at(u + ((next - u) * k) / 9, front, 0.04),
        at(u + ((next - u) * k) / 9, front, 0.98),
        0.012,
        "#5c6366",
      );
  });
  for (const u of stops(from + 0.4, to - 0.4, 5.4)) {
    metal.beam(at(u, front - 0.1, 0), at(u, front - 0.1, roof), 0.12, design.steel);
  }
};

const bullpen = (team: 0 | 1, parts: Parts, design: ParkDesign): void => {
  const side = team === 1 ? 1 : -1;
  const [a, b] = side > 0
    ? [fenceAt(BULLPEN.from), fenceAt(BULLPEN.to)]
    : [fenceAt(-BULLPEN.to), fenceAt(-BULLPEN.from)]; // prettier-ignore
  const { masonry, painted, metal } = parts;
  const y = 0.01;
  masonry.strip(path(a, b, 0.34, y), path(a, b, BULLPEN.depth, y), "#4d6b33");
  masonry.strip(path(a, b, BULLPEN.depth, 0), path(a, b, BULLPEN.depth, 3.6), design.brick);
  for (const u of [a, b]) {
    const near = at(u, 0.34, 0);
    const far = at(u, BULLPEN.depth, 0);
    const raised = (p: Point): Point => [p[0], 2.6, p[2]];
    painted.quad(near, far, raised(far), raised(near), design.wall);
    painted.quad(far, near, raised(near), raised(far), design.wall);
  }
  // Two straight throwing lanes alongside the wall, each with a mound, rubber and plate.
  const middle = wallAt((a + b) / 2);
  const along = [-middle.nz * side, middle.nx * side] as const;
  for (const lane of BULLPEN.lanes) {
    const spot = (t: number, h: number): Point => [
      middle.x + middle.nx * lane + along[0] * t,
      h,
      middle.z + middle.nz * lane + along[1] * t,
    ];
    const yaw = Math.atan2(along[0], along[1]);
    masonry.box(spot(9.2 - RUBBER_DISTANCE, 0), [1.1, 0.012, 1.7], yaw, "#9a5c38");
    masonry.box(spot(9.2, 0), [1.1, 0.06, 1.7], yaw, "#9a5c38");
    painted.box(spot(9.2, 0.12), [0.3, 0.012, 0.07], yaw, "#efece5");
    painted.box(spot(9.2 - RUBBER_DISTANCE, 0.02), [0.21, 0.008, 0.21], yaw, "#efece5");
  }
  for (const u of stops(a + 3, b - 3, 2)) {
    painted.box(at(u, BULLPEN.depth - 0.55, 0.42), [0.95, 0.03, 0.2], facing(u), "#8c6844");
    metal.box(at(u, BULLPEN.depth - 0.55, 0), [0.05, 0.21, 0.16], facing(u), "#3a3f41");
  }
};

export const buildDugouts = (
  teams: readonly [TeamLook, TeamLook],
  parts: Parts,
  design: ParkDesign,
): void => {
  dugout(0, teams[0], parts, design);
  dugout(1, teams[1], parts, design);
  bullpen(0, parts, design);
  bullpen(1, parts, design);
};
