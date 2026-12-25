import { DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from "three";

import { shade } from "./bowl";
import type { Landmark, ParkDesign } from "./design";
import { MeshBuilder, type Point } from "./meshBuilder";
import type { Atmosphere } from "./sky";
import { pick } from "./variety";

/**
 * What each park is named for, beyond right-center: over the low seats between the batter's eye and
 * the second deck, where the cameras behind the plate see it on every fly ball.
 */

/** Angle from straightaway center and metres from the plate. Nothing of it is in play. */
export const LANDMARK_AT = { angle: 0.31, metres: 190 } as const;
/** Metres to either side that are kept free of trees. */
export const LANDMARK_CLEARING = 26;

interface Site {
  /** Across as the plate sees it, up, and toward the plate, metres from the middle of the site. */
  at(x: number, y: number, z?: number): Point;
  yaw: number;
  solid: MeshBuilder;
  /** Windows and lamps, which shine at night. */
  glow: MeshBuilder;
  design: ParkDesign;
}

const siteOf = (design: ParkDesign): Site => {
  const { angle, metres } = LANDMARK_AT;
  const middle = [Math.sin(angle) * metres, -Math.cos(angle) * metres] as const;
  const yaw = -angle;
  return {
    at: (x, y, z = 0) => [
      middle[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
      y,
      middle[1] - x * Math.sin(yaw) + z * Math.cos(yaw),
    ],
    yaw,
    solid: new MeshBuilder(),
    glow: new MeshBuilder(),
    design,
  };
};

const LAMP = "#ffd98a";

/** A house with a gable facing the plate. Half sizes; `rise` is the height of its roof. */
const house = (
  { at, solid }: Site,
  { x = 0, z = 0, half, wall, rise, top }: { x?: number; z?: number; half: readonly [number, number, number]; wall: string; rise: number; top: string }, // prettier-ignore
): void => {
  const [w, h, d] = half;
  const [l, r, y] = [x - w, x + w, h * 2];
  for (const [from, to] of [[z + d, z - d], [z - d, z + d]] as const) // prettier-ignore
    solid.quad(at(from > to ? r : l, 0, from), at(from > to ? r : l, 0, to), at(from > to ? r : l, y, to), at(from > to ? r : l, y, from), shade(wall, 0.8)); // prettier-ignore
  for (const front of [z + d, z - d]) {
    solid.quad(at(l, 0, front), at(r, 0, front), at(r, y, front), at(l, y, front), wall);
    solid.quad(at(l, y, front), at(r, y, front), at(x, y + rise, front), at(x, y + rise, front), wall); // prettier-ignore
  }
  for (const side of [l - 0.6, r + 0.6])
    solid.quad(at(side, y - 0.4, z + d + 0.6), at(side, y - 0.4, z - d - 0.6), at(x, y + rise + 0.2, z - d - 0.6), at(x, y + rise + 0.2, z + d + 0.6), top); // prettier-ignore
};

/** A flat panel facing the plate. */
const panel = (
  b: MeshBuilder,
  { at }: Site,
  [x, y, z]: Point,
  [w, h]: readonly [number, number],
  color: string,
): void => {
  b.quad(at(x - w, y - h, z), at(x + w, y - h, z), at(x + w, y + h, z), at(x - w, y + h, z), color);
};

/** Arms that turn about a point, seen from the plate. */
const wheel = (
  { at, solid }: Site,
  [x, y, z]: Point,
  { spokes, radius, blade, color }: { spokes: number; radius: number; blade: number; color: string }, // prettier-ignore
): void => {
  for (let i = 0; i < spokes; i++) {
    const a = ((i + 0.35) / spokes) * Math.PI * 2;
    const b = a + blade / radius;
    const reach = (angle: number, r: number): Point =>
      at(x + Math.sin(angle) * r, y + Math.cos(angle) * r, z);
    solid.quad(reach(a, radius * 0.25), reach(b, radius * 0.25), reach(b, radius), reach(a, radius), color); // prettier-ignore
  }
};

const BUILD: Record<Landmark, (site: Site) => void> = {
  lighthouse: (site) => {
    const { at, solid, glow } = site;
    const bands = ["#e9e4d8", "#b03a34", "#e9e4d8", "#b03a34", "#e9e4d8"];
    bands.forEach((color, i) => {
      const [low, high] = [i * 7.6, (i + 1) * 7.6];
      solid.turned(at(0, low), [[5.2 - i * 0.55, 0], [5.2 - (i + 1) * 0.55, high - low]], color, 16); // prettier-ignore
    });
    solid.turned(at(0, 38), [[3.7, 0], [3.7, 0.7], [2, 0.7]], "#2b2f33", 16); // prettier-ignore
    glow.turned(at(0, 38.7), [[1.8, 0], [1.8, 3.6]], LAMP, 12); // prettier-ignore
    solid.turned(at(0, 42.3), [[2.6, 0], [1.3, 1.6], [0.1, 2.9]], "#8f2f2a", 12); // prettier-ignore
    house(site, { x: -13, half: [6, 2.6, 5], wall: "#ddd7c9", rise: 3.4, top: "#8f2f2a" });
    for (const x of [-15.5, -10.5]) panel(glow, site, [x, 2.8, 5.05], [0.8, 0.9], LAMP);
  },
  smokestacks: (site) => {
    const { at, solid, glow, design } = site;
    [
      [-9, 40],
      [0, 46],
      [9, 36],
    ].forEach(([x, height]) => {
      solid.turned(at(x!, 0, -4), [[2.7, 0], [1.9, height! - 3]], design.brick, 14); // prettier-ignore
      solid.turned(at(x!, height! - 3, -4), [[2.2, 0], [2.3, 1.1], [1.8, 3]], "#d9d2c4", 14); // prettier-ignore
    });
    solid.box(at(0, 0, 4), [20, 7.5, 6], site.yaw, shade(design.brick, 0.9));
    solid.box(at(0, 15, 4), [20.4, 0.5, 6.4], site.yaw, "#3a3632");
    for (let i = 0; i < 9; i++)
      panel(glow, site, [-17 + i * 4.25, 8.5, 10.1], [1.3, 3.4], "#ffb35c");
  },
  windmill: (site) => {
    const { at, solid } = site;
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const; // prettier-ignore
    const leg = (i: number, y: number): Point => {
      const spread = 5 - (y / 34) * 4.2;
      return at(legs[i % 4]![0] * spread, y, legs[i % 4]![1] * spread);
    };
    for (let i = 0; i < 4; i++) {
      solid.beam(leg(i, 0), leg(i, 34), 0.55, "#8d8f8c");
      for (let y = 0; y < 33; y += 6.8) solid.beam(leg(i, y), leg(i + 1, y + 6.8), 0.24, "#8d8f8c");
    }
    wheel(site, [0, 35.5, 2.2], { spokes: 16, radius: 7.6, blade: 1.9, color: "#c9ccc7" });
    solid.beam(at(0, 35.5, 2), at(0, 35.5, -6), 0.5, "#8d8f8c");
    solid.quad(at(0, 33.6, -5), at(0, 33.6, -10), at(0, 38.4, -10), at(0, 36.6, -5), "#a63d33");
    // Two silos and the shed between them.
    for (const [x, h] of [
      [-18, 19],
      [-10.5, 15],
    ] as const) {
      solid.turned(at(x, 0), [[3.4, 0], [3.4, h]], "#b9b6ab", 14); // prettier-ignore
      solid.turned(at(x, h), [[3.4, 0], [2.4, 1.9], [0.1, 2.9]], "#7d8486", 14); // prettier-ignore
    }
    house(site, { x: 15, half: [6, 3, 6], wall: "#a98d66", rise: 3.6, top: "#7a3c30" });
  },
  lantern: (site) => {
    const { at, solid, glow, design } = site;
    solid.box(at(0, 0), [4, 12, 4], site.yaw, design.brick);
    solid.box(at(0, 24), [4.8, 0.6, 4.8], site.yaw, "#d6c7a4");
    glow.box(at(0, 25.2), [3.3, 4.2, 3.3], site.yaw, "#ffc864");
    for (const [
      x,
      z,
    ] of [[-3.5, 3.5], [3.5, 3.5], [3.5, -3.5], [-3.5, -3.5], [0, 3.5], [0, -3.5], [3.5, 0], [-3.5, 0]]) // prettier-ignore
      solid.beam(at(x!, 25.2, z), at(x!, 33.6, z), 0.42, "#2f261c");
    solid.box(at(0, 33.6), [4.5, 0.4, 4.5], site.yaw, "#2f261c");
    solid.turned(at(0, 34.4), [[6, 0], [2.2, 3.4], [0.3, 7.2]], "#5a4a2e", 4); // prettier-ignore
    for (const y of [7, 14, 20]) panel(glow, site, [0, y, 4.05], [0.9, 1.5], LAMP);
  },
  watermill: (site) => {
    const { at, solid, glow } = site;
    house(site, { x: 3, half: [11, 11, 8], wall: "#b8b29d", rise: 13, top: "#4a3f35" });
    for (const y of [7, 13, 19]) for (const x of [-3, 3, 9]) panel(glow, site, [x, y, 8.05], [0.9, 1.3], LAMP); // prettier-ignore
    const hub: Point = [-13.5, 11, 9];
    wheel(site, hub, { spokes: 14, radius: 10.5, blade: 0.8, color: "#6b4a2f" });
    for (const r of [10.5, 8.2])
      for (let i = 0; i < 28; i++) {
        const [a, b] = [i, i + 1].map((k) => (k / 28) * Math.PI * 2);
        const rim = (t: number): Point => at(hub[0] + Math.sin(t) * r, hub[1] + Math.cos(t) * r, 9);
        solid.beam(rim(a!), rim(b!), 0.7, "#59402b");
      }
    solid.beam(at(-26, 21.4, 9), at(-10, 20.8, 9), 1.3, "#59402b");
    solid.beam(at(-24, 0, 9), at(-24, 21, 9), 0.7, "#59402b");
  },
  watertower: (site) => {
    const { at, solid, design } = site;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const foot = at(Math.sin(a) * 8, 0, Math.cos(a) * 8);
      const head = at(Math.sin(a) * 6, 27, Math.cos(a) * 6);
      const next = ((i + 1) / 6) * Math.PI * 2;
      solid.beam(foot, head, 0.7, design.steel);
      solid.beam(at(Math.sin(a) * 7, 13, Math.cos(a) * 7), at(Math.sin(next) * 7, 13, Math.cos(next) * 7), 0.3, design.steel); // prettier-ignore
    }
    solid.turned(at(0, 0), [[1, 0], [1, 25]], shade(design.roof, 0.7), 10); // prettier-ignore
    solid.turned(at(0, 25), [[1, 0], [6, 1.6], [8, 4.5], [8, 13]], design.roof, 20); // prettier-ignore
    solid.turned(at(0, 38), [[8.6, 0], [5, 3.2], [0.2, 5.4]], shade(design.roof, 1.2), 20); // prettier-ignore
    solid.turned(at(0, 29.5), [[9, 0], [9, 0.5], [8, 0.5]], design.steel, 20); // prettier-ignore
  },
  barn: (site) => {
    const { at, solid, design } = site;
    house(site, { x: 5, half: [13, 9, 12], wall: "#9c3029", rise: 13, top: "#5b5f60" });
    // White boards round the doors, crossed as on any barn.
    panel(solid, site, [5, 4.4, 12.06], [4.4, 4.4], "#7f2721");
    for (const [
      a,
      b,
    ] of [[[0.6, 0], [9.4, 8.8]], [[9.4, 0], [0.6, 8.8]], [[0.6, 8.8], [9.4, 8.8]], [[0.6, 0], [0.6, 8.8]], [[9.4, 0], [9.4, 8.8]]] as const) // prettier-ignore
      solid.beam(at(a[0], a[1], 12.2), at(b[0], b[1], 12.2), 0.5, "#efeae0");
    panel(solid, site, [5, 22, 12.06], [2, 2.2], "#efeae0");
    solid.turned(at(-13, 0), [[4, 0], [4, 31]], "#c4bfb2", 16); // prettier-ignore
    solid.turned(at(-13, 31), [[4, 0], [3, 2.4], [0.1, 3.8]], design.roof, 16); // prettier-ignore
  },
  // Far off, across the whole outfield.
  mountains: ({ solid, design }) => {
    for (let i = 0; i < 15; i++) {
      const angle = -0.95 + i * 0.135 + (pick(design.seed, i, 90) - 0.5) * 0.08;
      const metres = 880 + (i % 3) * 60;
      const height = 92 + 95 * pick(design.seed, i, 91);
      const wide = height * (1.15 + 0.4 * pick(design.seed, i, 92));
      const base: Point = [Math.sin(angle) * metres, -4, -Math.cos(angle) * metres];
      const rock = ["#5f6b70", "#566267", "#68757a"][i % 3]!;
      const snow = 0.66;
      solid.turned(base, [[wide, 0], [wide * 0.55, height * 0.42], [wide * (1 - snow) * 0.86, height * snow]], rock, 9); // prettier-ignore
      solid.turned([base[0], base[1] + height * snow, base[2]], [[wide * (1 - snow) * 0.86, 0], [0.5, height * (1 - snow)]], "#e4e9ec", 9); // prettier-ignore
    }
  },
  bridge: ({ at, solid, glow }) => {
    const paint = "#a8483a";
    const deck = 14;
    const cable = (x: number): number => deck + 3 + 23 * (Math.abs(x) / 30) ** 2;
    for (const x of [-30, 30])
      for (const z of [-4, 4]) {
        solid.beam(at(x, 0, z), at(x, 42, z), 1.7, paint);
        solid.beam(at(x, 40, -4), at(x, 40, 4), 1.2, paint);
        solid.beam(at(x, 26, -4), at(x, 26, 4), 1.2, paint);
      }
    solid.beam(at(-75, deck, 0), at(75, deck, 0), 2.4, shade(paint, 0.7));
    for (const z of [-4, 4]) {
      for (let x = -30; x < 30; x += 4) {
        solid.beam(at(x, cable(x), z), at(x + 4, cable(x + 4), z), 0.6, paint);
        solid.beam(at(x, deck, z), at(x, cable(x), z), 0.2, paint);
      }
      for (const side of [-1, 1])
        solid.beam(at(side * 30, 40, z), at(side * 75, deck, z), 0.6, paint);
    }
    for (let x = -66; x <= 66; x += 12) glow.box(at(x, deck + 4, 4), [0.4, 0.4, 0.4], 0, LAMP);
  },
  cannery: (site) => {
    const { at, solid, glow, design } = site;
    const wall = design.brick;
    solid.box(at(0, 0), [27, 6.5, 9], site.yaw, wall);
    // Saw teeth: each has a wall of glass and a long slope behind it.
    for (let i = 0; i < 6; i++) {
      const [l, r] = [-27 + i * 9, -18 + i * 9];
      for (const z of [9, -9])
        solid.quad(at(l, 13, z), at(r, 13, z), at(l, 19, z), at(l, 19, z), shade(wall, 0.9));
      solid.quad(at(r, 13, 9), at(r, 13, -9), at(l, 19, -9), at(l, 19, 9), design.roof);
      glow.quad(at(l, 13, -9), at(l, 13, 9), at(l, 19, 9), at(l, 19, -9), "#cfe0dc");
    }
    for (let i = 0; i < 9; i++) panel(glow, site, [-24 + i * 6, 6.5, 9.06], [1.9, 2.6], LAMP);
    solid.turned(at(19, 0, -13), [[2.3, 0], [1.6, 36]], shade(wall, 0.85), 14); // prettier-ignore
    solid.turned(at(19, 36, -13), [[1.9, 0], [1.9, 1.4]], "#d9d2c4", 14); // prettier-ignore
  },
};

export const createLandmark = (design: ParkDesign, a: Atmosphere) => {
  const site = siteOf(design);
  BUILD[design.landmark](site);
  const night = a.floodlights > 0.8;
  const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: DoubleSide });
  // The floodlights point at the field and hardly reach what stands behind them.
  if (night) solid.color.setScalar(0.32);
  const glow = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  glow.color.setScalar(0.35 + a.floodlights * 1.15);
  const group = new Group();
  group.name = "landmark";
  const meshes = [new Mesh(site.solid.build(), solid)];
  if (!site.glow.empty)
    meshes.push(new Mesh<never, never>(site.glow.build() as never, glow as never));
  group.add(...meshes);
  return {
    group,
    dispose: () => {
      meshes.forEach(({ geometry }) => geometry.dispose());
      solid.dispose();
      glow.dispose();
    },
  };
};
