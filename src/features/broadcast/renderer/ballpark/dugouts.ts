import { PEN, penEnds, penMoundHeight, penPoint, penYaw } from "@feat/broadcast/field/bullpen";

import type { TeamLook } from "../types";
import { shade } from "./bowl";
import type { ParkDesign } from "./design";
import { BULLPEN, DUGOUT, dugoutCentre, offsetPoint, stops, wallAt } from "./layout";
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
const drinks = (
  u: number,
  out: number,
  { spot, yaw, parts }: { spot: typeof at; yaw: number; parts: Parts },
): void => {
  const { painted, metal } = parts;
  painted.box(spot(u, out, 0.7), [0.55, 0.02, 0.27], yaw, "#d3d0c8");
  for (const side of [-0.48, 0.48])
    metal.box(spot(u + side, out, 0), [0.025, 0.35, 0.22], yaw, "#3a3f41");
  for (const side of [-0.27, 0.2]) {
    const base = spot(u + side, out, 0.74);
    painted.turned(base, [[0.17, 0], [0.19, 0.08], [0.19, 0.42]], "#d96a1e", 12); // prettier-ignore
    painted.turned([base[0], 1.16, base[2]], [[0.2, 0], [0.2, 0.06], [0.05, 0.09], [0, 0.09]], "#ecebe6", 12); // prettier-ignore
  }
  for (const side of [0.42, 0.49])
    painted.turned(spot(u + side, out - 0.12, 0.74), [[0.03, 0], [0.04, 0.3], [0, 0.3]], "#efeeea", 8); // prettier-ignore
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
  for (const [u, out] of [
    [from + 1.5, back - 0.45],
    [to - 3.1, back - 0.4],
  ] as const)
    drinks(u, out, { spot: at, yaw: facing(u), parts });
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

const bullpen = (team: 0 | 1, look: TeamLook, parts: Parts, design: ParkDesign): void => {
  const [a, b] = penEnds(team);
  const { masonry, painted, metal } = parts;
  const { depth, back } = BULLPEN;
  masonry.strip(path(a, b, depth, 0), path(a, b, depth, back), design.brick);
  // The top of the wall runs on to the foot of the seats behind it.
  masonry.strip(path(a, b, depth - 0.06, back), path(a, b, depth + 1.8, back), design.concrete);
  for (const u of [a, b]) {
    const near = at(u, 0.34, 0);
    const far = at(u, depth, 0);
    const [low, high] = [near, far].map((p): Point => [p[0], 2.6, p[2]]);
    painted.quad(near, far, high, low, design.wall);
    painted.quad(far, near, low, high, design.wall);
  }

  /** A place in the pen, and pieces that run along it. */
  const spot = (along: number, out: number, y: number): Point => {
    const [x, z] = penPoint(team, { along, out });
    return [x, y, z];
  };
  const yaw = penYaw(team, "field");
  const lengthways = (from: number, to: number, out: number, y: number, thick: Point): void => {
    const half = (to - from) / 2;
    painted.box(spot(from + half, out, y), [half, thick[1], thick[2]], yaw, "#9b7148");
  };
  for (const lane of PEN.lanes) {
    const top = penMoundHeight({ along: PEN.rubber, out: lane });
    const across = penYaw(team, "plate");
    painted.box(
      spot(PEN.rubber + 0.076, lane, top - 0.02),
      [0.305, 0.016, 0.076],
      across,
      "#e9e6df",
    );
    painted.box(spot(PEN.plate, lane, 0.003), [0.216, 0.006, 0.216], across, "#e9e6df");
  }

  // One long bench of planks with a back to lean on.
  const { from, to, out } = PEN.bench;
  for (const slat of [-0.13, 0, 0.13]) lengthways(from, to, out + slat, 0.4, [0, 0.025, 0.055]);
  for (const y of [0.6, 0.78]) lengthways(from, to, out + 0.27, y, [0, 0.055, 0.018]);
  for (const s of stops(from + 0.25, to - 0.25, 1.7)) {
    metal.beam(spot(s, out - 0.16, 0), spot(s, out - 0.16, 0.4), 0.05, "#3a3f41");
    metal.beam(spot(s, out + 0.2, 0), spot(s, out + 0.31, 0.92), 0.05, "#3a3f41");
    metal.beam(spot(s, out - 0.18, 0.38), spot(s, out + 0.24, 0.38), 0.05, "#3a3f41");
  }
  drinks(to + 0.95, out + 0.1, { spot, yaw, parts });

  // The door to the clubhouse, in its frame. The wall it is in curves, unlike the bench.
  const door = (a + b) / 2 + (team === 1 ? PEN.door : -PEN.door);
  painted.box(at(door, depth - 0.02, 0), [0.56, 1.06, 0.03], facing(door), design.concrete);
  painted.box(at(door, depth - 0.05, 0), [0.47, 1.01, 0.03], facing(door), design.steel);
  metal.box(at(door + 0.36, depth - 0.11, 1), [0.05, 0.02, 0.03], facing(door), "#b9bcbc");

  // A padded rail to lean on, like the one in front of the dugout.
  const rail = PEN.rail;
  const posts = stops(rail.from, rail.to, 1.9);
  posts.forEach((s, i) => {
    metal.beam(spot(s, rail.out, 0), spot(s, rail.out, 1.02), 0.06, design.steel);
    const next = posts[i + 1];
    if (next === undefined) return;
    const pad = shade(look.primary, 0.5);
    metal.beam(spot(s, rail.out, 1.02), spot(next, rail.out, 1.02), 0.13, pad);
    metal.beam(spot(s, rail.out, 0.5), spot(next, rail.out, 0.5), 0.04, design.steel);
  });
};

export const buildDugouts = (
  teams: readonly [TeamLook, TeamLook],
  parts: Parts,
  design: ParkDesign,
): void => {
  dugout(0, teams[0], parts, design);
  dugout(1, teams[1], parts, design);
  bullpen(0, teams[0], parts, design);
  bullpen(1, teams[1], parts, design);
};
