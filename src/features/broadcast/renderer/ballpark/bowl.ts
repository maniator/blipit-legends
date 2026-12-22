import type { ParkDesign } from "./design";
import { offsetPoint, stops } from "./layout";
import { MeshBuilder, type Point } from "./meshBuilder";
import { aisleAt, type Row, rowPath, type Section, SECTIONS, type Tier, TIERS } from "./stands";

/** The seating bowl: stepped concrete, aisles, railings, club level, facade and roof. */

export interface BowlParts {
  masonry: MeshBuilder;
  painted: MeshBuilder;
  metal: MeshBuilder;
  /** Lit windows and concourse lights. */
  glow: MeshBuilder;
}

const raise = (path: readonly (readonly [number, number])[], y: number): Point[] =>
  path.map(([x, z]) => [x, y, z]);

/** Sloping row colours: treads catch grime, so they are darker than the risers. */
const steps = (section: Section, parts: BowlParts, design: ParkDesign): void => {
  const { from, to, rows, tier } = section;
  const tread = shade(design.concrete, 0.8);
  rows.forEach((row, i) => {
    const front = rowPath(from, to, row.out, 3);
    const back = rowPath(from, to, row.out + tier.tread, 3);
    parts.masonry.strip(raise(front, row.y), raise(back, row.y), tread);
    const below = rows[i - 1]?.y ?? Math.max(0, row.y - 0.9);
    parts.masonry.strip(raise(front, below), raise(front, row.y), design.concrete);
    const next = rows[i + 1];
    if (next) aisleStep(section, row, next.y, parts, design);
  });
};

/** An aisle runs along each section's first side; a deck's first section has it all to one side. */
const aisleStep = (
  s: Section,
  row: Row,
  next: number,
  parts: BowlParts,
  design: ParkDesign,
): void => {
  // One step halfway up each row, with a painted edge.
  const { x, z, yaw, halfWidth } = aisleAt(s, row.out + s.tier.tread * (0.5 + 0.25));
  const rise = (next - row.y) / 2;
  parts.masonry.box(
    [x, row.y, z],
    [halfWidth, rise / 2, s.tier.tread * 0.25],
    yaw,
    shade(design.concrete, 0.74),
  );
  const edge = aisleAt(s, row.out + s.tier.tread * 0.53);
  parts.painted.box([edge.x, row.y + rise, edge.z], [halfWidth, 0.006, 0.03], yaw, "#d8b23a");
};

const railings = (section: Section, parts: BowlParts, design: ParkDesign): void => {
  const { from, to, rows, tier } = section;
  const first = rows[0]!;
  if (tier.name === "lower") return;
  const front = raise(rowPath(from, to, first.out - 0.06, 3), first.y);
  for (const h of [0.35, 0.65, 0.95]) {
    for (let i = 1; i < front.length; i++) {
      parts.metal.beam(up(front[i - 1]!, h), up(front[i]!, h), 0.045, design.steel);
    }
  }
  front.forEach((p) => parts.metal.beam(p, up(p, 0.95), 0.05, design.steel));
};

/** Painted fascia under the front of a deck, and the wall closing off its back. */
const fascia = (
  tier: Tier,
  sections: readonly Section[],
  parts: BowlParts,
  design: ParkDesign,
): void => {
  const depth = tier.name === "upper" || tier.name === "porch" ? 1.5 : 0;
  for (const s of sections) {
    const first = s.rows[0]!;
    const last = s.rows[s.rows.length - 1]!;
    const backOut = last.out + tier.tread;
    const back = rowPath(s.from, s.to, backOut, 3);
    parts.painted.strip(raise(back, last.y), raise(back, last.y + 1.15), design.steel);
    parts.masonry.strip(
      [...raise(back, 0)].reverse(),
      [...raise(back, last.y + 1.15)].reverse(),
      design.brick,
    );
    if (tier.name === "upper") exterior(s, backOut, last.y, parts, design);
    if (depth) {
      const front = rowPath(s.from, s.to, first.out - 0.12, 3);
      parts.painted.strip(
        raise(front, first.y - depth),
        raise(front, first.y + 0.12),
        design.steel,
      );
      // Underside, seen from the lower seats.
      parts.masonry.strip(
        raise(back, last.y - 1.3),
        raise(front, first.y - depth),
        shade(design.concrete, 0.55),
      );
    }
  }
};

/** Arcade of tall windows between brick piers around the outside of the main stand. */
const exterior = (
  s: Section,
  out: number,
  top: number,
  parts: BowlParts,
  design: ParkDesign,
): void => {
  const at = (u: number, extra: number, y: number): Point => {
    const [x, z] = offsetPoint(u, out + extra);
    return [x, y, z];
  };
  const bays = stops(s.from, s.to, 5.2);
  bays.slice(1).forEach((b, i) => {
    const a = bays[i]!;
    const inset = (b - a) * 0.2;
    for (const [low, high] of [
      [0.4, 5.2],
      [7, 12],
      [14, top - 1.2],
    ] as const) {
      // prettier-ignore
      parts.glow.quad(at(b - inset, 0.06, low), at(a + inset, 0.06, low), at(a + inset, 0.06, high), at(b - inset, 0.06, high), "#d9b98a"); // prettier-ignore
    }
    parts.masonry.beam(at(a, 0.2, 0), at(a, 0.2, top + 1.2), 0.9, shade(design.brick, 0.85));
  });
  for (const y of [6.1, 13]) {
    const band = raise(rowPath(s.from, s.to, out + 0.25, 3), y).reverse();
    parts.painted.strip(
      band,
      band.map((p) => up(p, 0.5)),
      "#cfc8b8",
    );
  }
};

/** Suites and press level tucked between the decks. */
const clubLevel = (parts: BowlParts, design: ParkDesign): void => {
  const lower = TIERS.find((t) => t.name === "lower")!;
  const upper = TIERS.find((t) => t.name === "upper")!;
  const top = SECTIONS.find((s) => s.tier === lower)!.rows.at(-1)!;
  const out = top.out + lower.tread;
  const floor = top.y + 1.15;
  const ceiling = upper.baseHeight - 0.6;
  const path = raise(rowPath(lower.from, lower.to, out + 0.25, 3.4), 0);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const mix = (t: number, y: number): Point => [
      a[0] + (b[0] - a[0]) * t,
      y,
      a[2] + (b[2] - a[2]) * t,
    ];
    const pane = (
      l: number,
      r: number,
      y0: number,
      y1: number,
      to: MeshBuilder,
      color: string,
    ): void => {
      to.quad(mix(l, y0), mix(r, y0), mix(r, y1), mix(l, y1), color);
    };
    pane(0, 1, floor - 0.1, floor + 0.55, parts.painted, "#d9d3c6");
    pane(0, 0.06, floor + 0.55, ceiling, parts.painted, design.steel);
    pane(0.94, 1, floor + 0.55, ceiling, parts.painted, design.steel);
    pane(0.06, 0.94, ceiling - 0.4, ceiling, parts.painted, design.steel);
    const warm = ["#ffd9a0", "#ffe6bf", "#e8c48c", "#8d7a5e", "#ffdfae"][(i * 7) % 5]!;
    // A lit ceiling, a room fading into shade, and the dark shapes of tables and guests below.
    const sill = floor + 0.55;
    const head = ceiling - 0.4;
    const at = (t: number): number => sill + (head - sill) * t;
    pane(0.06, 0.94, at(0.82), head, parts.glow, warm);
    pane(0.06, 0.94, at(0.4), at(0.82), parts.glow, shade(warm, 0.62));
    for (let k = 0; k < 11; k++) {
      const [l, r] = [k, k + 1].map((n) => 0.06 + (0.88 * n) / 11) as [number, number];
      const tall = 0.08 + 0.2 * (((i * 13 + k * 29) % 17) / 17);
      pane(l, r, at(0), at(tall), parts.glow, shade(warm, 0.2));
      pane(l, r, at(tall), at(0.4), parts.glow, shade(warm, 0.42));
    }
    for (const t of [0.28, 0.5, 0.72]) {
      parts.metal.beam(mix(t, sill), mix(t, head), 0.1, design.steel);
    }
  }
};

/** Cantilevered canopy over the last rows of the upper deck. */
const roof = (parts: BowlParts, design: ParkDesign): void => {
  const upper = TIERS.find((t) => t.name === "upper")!;
  const top = SECTIONS.find((s) => s.tier === upper)!.rows.at(-1)!;
  const inner = upper.start + 3.5;
  const outer = top.out + 3.2;
  const low = top.y + 5.2;
  const high = top.y + 6.6;
  const front = raise(rowPath(upper.from, upper.to, inner, 4.2), high);
  const back = raise(rowPath(upper.from, upper.to, outer, 4.2), low);
  parts.metal.strip(front, back, design.roof);
  parts.metal.strip(
    [...back].map((p) => up(p, -0.25)),
    [...front].map((p) => up(p, -0.25)),
    "#d5d8d6",
  );
  parts.painted.strip(
    [...front].map((p) => up(p, -0.75)),
    front,
    "#e6e2d8",
  );
  const deck = (u: number, out: number, y: number): Point => {
    const [x, z] = offsetPoint(u, out);
    return [x, y, z];
  };
  for (const u of stops(upper.from + 2, upper.to - 2, 8.4)) {
    const foot = deck(u, top.out + 0.8, top.y + 0.9);
    const head = deck(u, top.out + 1, low + 0.2);
    parts.metal.beam(foot, head, 0.32, design.steel);
    parts.metal.beam(
      deck(u, top.out + 0.9, low - 2.4),
      deck(u, inner + 3, high - 1),
      0.18,
      design.steel,
    );
    parts.metal.beam(
      deck(u, inner + 0.2, high - 0.5),
      deck(u, outer, low - 0.2),
      0.24,
      design.steel,
    );
  }
};

const up = (p: Point, by: number): Point => [p[0], p[1] + by, p[2]];

export const shade = (hex: string, by: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number): string =>
    Math.min(255, Math.round(((n >> shift) & 255) * by))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(16)}${channel(8)}${channel(0)}`;
};

export const buildBowl = (parts: BowlParts, design: ParkDesign): void => {
  for (const s of SECTIONS) {
    steps(s, parts, design);
    railings(s, parts, design);
  }
  for (const t of TIERS) {
    const sections = SECTIONS.filter((s) => s.tier === t);
    fascia(t, sections, parts, design);
    // End walls where a tier stops in mid-air.
    for (const [s, u, flip] of [
      [sections[0]!, t.from, false],
      [sections[sections.length - 1]!, t.to, true],
    ] as const) {
      endWall(s, u, flip, parts, design);
    }
  }
  clubLevel(parts, design);
  roof(parts, design);
};

const endWall = (
  s: Section,
  u: number,
  flip: boolean,
  parts: BowlParts,
  design: ParkDesign,
): void => {
  s.rows.forEach((row) => {
    const [ax, az] = offsetPoint(u, row.out);
    const [bx, bz] = offsetPoint(u, row.out + s.tier.tread);
    const foot = s.tier.name === "upper" || s.tier.name === "porch" ? Math.max(0, row.y - 1.6) : 0;
    const a: Point = [ax, foot, az];
    const b: Point = [bx, foot, bz];
    const c: Point = [bx, row.y, bz];
    const d: Point = [ax, row.y, az];
    if (flip) parts.masonry.quad(a, b, c, d, design.concrete);
    else parts.masonry.quad(b, a, d, c, design.concrete);
  });
};
