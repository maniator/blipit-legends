import { bullpenSpot, RUBBER_DISTANCE } from "@feat/broadcast/field/geometry";

import type { TeamLook } from "../types";
import { shade } from "./bowl";
import type { ParkDesign } from "./design";
import { BULLPEN, DUGOUT, dugoutCentre, fenceAt, offsetPoint, stops, wallAt } from "./layout";
import type { MeshBuilder, Point } from "./meshBuilder";
import { rowPath } from "./stands";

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

const dugout = (team: 0 | 1, look: TeamLook, parts: Parts, design: ParkDesign): void => {
  const centre = dugoutCentre(team);
  const from = centre - DUGOUT.length / 2;
  const to = centre + DUGOUT.length / 2;
  const { front, back, roof } = DUGOUT;
  const { masonry, painted, metal, glow } = parts;
  masonry.strip(path(from, to, front, 0.012), path(from, to, back, 0.012), "#5b5e5c");
  masonry.strip(path(from, to, back, 0), path(from, to, back, roof), shade(look.primary, 0.75));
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
  for (const u of stops(from + 1.2, to - 3.2, 1.6).slice(0, -1)) {
    const mid = u + 0.75;
    painted.box(at(mid, back - 0.62, 0.4), [0.8, 0.03, 0.2], yawAt(mid), "#9b7148");
    painted.box(at(mid, back - 0.36, 0.55), [0.8, 0.17, 0.02], yawAt(mid), "#9b7148");
    metal.box(at(mid, back - 0.6, 0), [0.04, 0.2, 0.18], yawAt(mid), "#3a3f41");
    painted.box(at(mid, back - 0.16, 1.45), [0.78, 0.02, 0.16], yawAt(mid), "#d8d5cc");
    painted.box(at(mid, back - 0.16, 1.8), [0.78, 0.02, 0.16], yawAt(mid), "#d8d5cc");
    painted.box(at(mid - 0.35, back - 0.16, 1.49), [0.12, 0.09, 0.13], yawAt(mid), look.primary);
    painted.box(at(mid + 0.3, back - 0.16, 1.49), [0.12, 0.09, 0.13], yawAt(mid), look.primary);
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
  painted.box(at(from + 0.6, back - 0.5, 0.6), [0.2, 0.28, 0.2], yawAt(from + 0.6), "#e08a2b");
  // Padded rail with openings at both ends for players to pass through.
  const rail = [...stops(from + 2.6, to - 2.6, 1.9)];
  rail.forEach((u, i) => {
    metal.beam(at(u, front, 0), at(u, front, 1.02), 0.06, design.steel);
    const next = rail[i + 1];
    if (next === undefined) return;
    metal.beam(at(u, front, 0.5), at(next, front, 0.5), 0.04, design.steel);
    metal.beam(at(u, front, 1.02), at(next, front, 1.02), 0.13, shade(look.primary, 0.85));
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
  // Two throwing lanes parallel to the wall, each with a mound, rubber and plate.
  const [sx, sz] = bullpenSpot(team);
  const heading = Math.atan2(sx, -sz) + Math.PI / 2;
  for (const lane of [0.9, 3.6]) {
    const out = [Math.sin(Math.atan2(sx, -sz)), -Math.cos(Math.atan2(sx, -sz))] as const;
    const along = [Math.sin(heading), -Math.cos(heading)] as const;
    const spot = (t: number, h: number): Point => [
      sx + out[0] * lane + along[0] * t * -side,
      h,
      sz + out[1] * lane + along[1] * t * -side,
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
