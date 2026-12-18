import { Joint, Tint } from "./fan";
import type { PersonMesh, Point, Ring } from "./personMesh";

const { Body } = Joint;
const { Shirt, Skin, Pants, Accent, Team, Shoes, Fixed } = Tint;

function legs(m: PersonMesh, side: number, bulk: number) {
  const { style, detailed, loft, patch } = m;
  const thigh = side > 0 ? Joint.LeftThigh : Joint.RightThigh;
  const shin = side > 0 ? Joint.LeftShin : Joint.RightShin;
  const foot = side > 0 ? Joint.LeftFoot : Joint.RightFoot;
  const x = side * 0.11;
  const shorts = style.pants === "shorts";
  const width = bulk * 0.088;
  const sides = detailed ? 8 : 5;
  // Broad seated quadriceps taper into the patella; the hip and knee
  // overlap adjacent joints so standing and walking preserve the silhouette.
  const end = shorts ? 0.303 : 0.453;
  const upper: Ring[] = [
    [-0.067, width * 0.77, 0.069, x * 0.73, 0.482, 0.71],
    [0.075, width, 0.101, x * 0.92, 0.489, 0.86],
    [end - 0.026, width * (shorts ? 0.94 : 0.71), shorts ? 0.082 : 0.075, x, 0.477],
    [end, width * (shorts ? 0.96 : 0.41), shorts ? 0.081 : 0.036, x, 0.47, 0.86],
  ];
  if (detailed) upper.splice(2, 0, [end * 0.72, width * 0.92, 0.091, x, 0.485, 0.96]);
  loft(thigh, Pants, sides, upper, { axis: "z" });
  if (shorts)
    loft(
      thigh,
      Skin,
      sides,
      [
        [0.286, width * 0.79, 0.071, x, 0.473, 0.7],
        [0.392, width * 0.69, 0.071, x, 0.469],
        [0.456, width * 0.47, 0.038, x, 0.466],
      ],
      { axis: "z" },
    );
  const calf: Ring[] = [
    [0.083, width * 0.54, 0.052, x, 0.389, 0.73],
    [0.307, width * 0.72, 0.075, x, 0.373, 0.92],
    [0.441, width * 0.64, 0.059, x, 0.384],
    [0.495, width * 0.57, 0.049, x, 0.38, 0.91],
  ];
  if (detailed) calf.splice(1, 0, [0.153, width * 0.51, 0.046, x, 0.384, 0.94]);
  loft(shin, shorts ? Skin : Pants, sides, calf);
  if (shorts && detailed)
    loft(
      shin,
      Fixed,
      7,
      [
        [0.088, 0.05, 0.055, x, 0.39],
        [0.172, 0.053, 0.057, x, 0.387, 0.86],
      ],
      { color: 0xe2e0da },
    );
  const sole: Ring[] = [
    [0.008, 0.053, 0.127, x, 0.45, 0.58],
    [0.037, 0.059, 0.134, x, 0.45],
    [0.081, 0.057, 0.112, x, 0.431],
    [0.129, 0.05, 0.066, x, 0.385, 0.83],
  ];
  loft(foot, Shoes, sides, sole, {
    shape(p, a, k, color) {
      if (k === 0) color.setHex(0x9d9d9d);
      if (k === 2) p[1] -= 0.018 * Math.cos(a);
    },
  });
  if (detailed) {
    loft(
      foot,
      Fixed,
      8,
      [
        [0.008, 0.054, 0.131, x, 0.45, 0.71],
        [0.026, 0.06, 0.137, x, 0.45],
      ],
      { color: 0xd4d0c6, open: true },
    );
    patch(foot, Accent, [
      [x - 0.025, 0.091, 0.487],
      [x + 0.025, 0.091, 0.487],
      [x + 0.022, 0.106, 0.469],
      [x - 0.022, 0.106, 0.469],
    ]);
  }
}

function arm(m: PersonMesh, side: number, bulk: number) {
  const { style, detailed, loft } = m;
  const upper = side > 0 ? Joint.LeftArm : Joint.RightArm;
  const lower = side > 0 ? Joint.LeftForearm : Joint.RightForearm;
  const long = style.shirt === "hoodie" || style.shirt === "jacket";
  const x = side * 0.212;
  const sides = detailed ? 8 : 5;
  const size = bulk * (long ? 0.063 : 0.055);
  const elbow: Ring = [0.671, size * 0.69, size * 0.69, x, 0, 0.75];
  if (!long)
    loft(upper, Skin, sides, [
      elbow,
      [0.738, size * 0.88, size * 0.89, x, 0],
      [0.846, size * 0.92, size * 0.98, x, 0, 0.91],
    ]);
  const hem = long ? 0.67 : style.shirt === "jersey" ? 0.78 : 0.821;
  const sleeves: Ring[] = [
    [hem, size * 1.05, size * 1.08, x, 0, 0.76],
    [hem + 0.043, size * 1.09, size * 1.12, x, 0],
    [0.95, size * 1.19, size * 1.23, x * 0.877, 0],
    [1.004, size * 0.91, size * 0.92, x * 0.732, 0, 0.92],
  ];
  if (detailed) sleeves.splice(2, 0, [0.893, size * 1.13, size * 1.15, x * 0.95, 0, 0.95]);
  loft(upper, Shirt, sides, sleeves);
  if (detailed && style.shirt === "jersey")
    loft(
      upper,
      Accent,
      sides,
      [
        [hem + 0.01, size * 1.111, size * 1.13, x, 0],
        [hem + 0.028, size * 1.12, size * 1.15, x, 0],
      ],
      { open: true },
    );
  const sleeve: Ring[] = [
    [0.447, size * 0.58, size * 0.69, x, 0, 0.79],
    [0.593, size * 0.81, size * 0.87, x, 0.004],
    [0.68, size * 0.91, size * 0.92, x, 0, 0.92],
    [0.735, size * 0.72, size * 0.79, x, 0, 0.84],
  ];
  if (detailed) sleeve.splice(1, 0, [0.504, size * 0.61, size * 0.75, x, 0, 0.96]);
  loft(lower, long ? Shirt : Skin, sides, sleeve);
  if (long && detailed)
    loft(
      lower,
      style.shirt === "jacket" ? Accent : Shirt,
      7,
      [
        [0.45, size * 0.65, size * 0.76, x, 0, 0.74],
        [0.481, size * 0.68, size * 0.79, x, 0, 0.82],
      ],
      { open: true },
    );
  const hand: Ring[] = [
    [0.348, 0.021, 0.029, x, 0.009, 0.77],
    [0.395, 0.029, 0.042, x, 0.002],
    [0.46, 0.025, 0.033, x, 0, 0.93],
  ];
  if (detailed) hand.splice(1, 0, [0.361, 0.026, 0.038, x, 0.007, 0.88]);
  loft(lower, Skin, detailed ? 7 : 4, hand);
  if (detailed)
    loft(lower, Skin, 5, [
      [0.38, 0.011, 0.013, x - side * 0.022, 0.046],
      [0.408, 0.017, 0.019, x - side * 0.021, 0.033],
      [0.434, 0.014, 0.017, x - side * 0.011, 0.024],
    ]);
}

export function body(m: PersonMesh) {
  const { style, detailed, loft, patch, ribbon, noise } = m;
  const child = style.age === "child";
  const large = style.build === "heavy";
  const sport = style.build === "athletic";
  const slim = style.build === "slim";
  const female = style.sex === "female";
  const hoodie = style.shirt === "hoodie";
  const jacket = style.shirt === "jacket";
  const layer = hoodie || jacket;
  const trim = style.team === "neutral" ? Accent : Team;
  const bulk =
    (large ? 1.16 : sport ? 1.09 : slim ? 0.88 : 1) * (female ? 0.94 : 1) * (child ? 0.91 : 1);
  const broad = (large ? 1.12 : sport ? 1.14 : slim ? 0.92 : 1) * (female ? 0.94 : 1);
  const waist = (large ? 0.182 : slim ? 0.119 : 0.142) * (female ? 0.94 : 1) + (layer ? 0.014 : 0);
  const chest = 0.155 * broad + (layer ? 0.008 : 0);
  const belly = (large ? 0.164 : slim ? 0.097 : 0.116) + (layer ? 0.012 : 0);
  const depth = (large ? 0.139 : slim ? 0.098 : 0.12) + (layer ? 0.012 : 0);
  const shoulder = 0.185 * broad;
  const hip = (female ? 0.176 : 0.161) * (large ? 1.1 : slim ? 0.87 : 1);
  const tilt = (noise(7) - 0.5) * 0.019;
  // The trouser seat bridges independent thigh pivots as fans stand up.
  const seat: Ring[] = [
    [0.398, hip * 0.72, 0.071, 0, 0.012, 0.72],
    [0.55, hip * 0.93, 0.105, 0, 0.02, 0.78],
  ];
  if (detailed)
    seat.splice(1, 0, [0.454, hip, 0.119, 0, 0.006, 0.9], [0.503, hip, 0.129, 0, 0.014]);
  loft(Body, Pants, detailed ? 10 : 5, seat);
  const rows: Ring[] = [
    [0.511, hip, 0.122, 0, 0.028, 0.73],
    [0.572, hip * 1.01, 0.121, 0, 0.021, 0.87],
    [0.688, waist, belly, 0, large ? 0.048 : 0.021],
    [0.857, chest, depth, 0, 0.012],
    [0.953, shoulder, depth * 0.85, 0, 0],
    [1.011, shoulder * 0.76, 0.079, 0, 0, 0.94],
    [1.036, 0.071, 0.067, 0, 0, 0.78],
  ];
  if (detailed) {
    rows.splice(1, 0, [0.539, hip * 0.999, 0.118, 0, 0.028, 0.82]);
    rows.splice(4, 0, [
      0.787,
      (waist + chest) * 0.5,
      (belly + depth) * 0.5,
      0,
      large ? 0.022 : 0.012,
      0.96,
    ]);
  }
  const sections = detailed ? 14 : 7;
  const collar = style.shirt === "jersey" ? 0.062 : 0.035;
  loft(Body, Shirt, sections, rows, {
    shape(p, a, k, color) {
      const front = Math.max(0, Math.cos(a));
      if (k === rows.length - 1) p[1] -= collar * front ** 3;
      if (k === rows.length - 2) p[1] -= collar * 0.74 * front ** 3;
      if (k < rows.length - 2) p[1] += tilt * Math.sin(a);
      if (detailed && p[1] < 0.71) {
        const fold = Math.sin(8 * a + 1.9 * k + noise(23) * 2);
        p[2] += 0.005 * fold;
        color.multiplyScalar(0.96 + 0.04 * fold);
      }
      color.multiplyScalar(1 - 0.18 * Math.abs(Math.sin(a)) ** 6);
    },
  });
  loft(Body, Skin, detailed ? 9 : 5, [
    [0.956, 0.063, 0.063, 0, 0, 0.74],
    [1.047, 0.058, 0.064, 0, 0, 0.82],
    [1.115, 0.061, 0.069, 0, 0.012, 0.68],
  ]);
  // The collar follows the sloped neckline, including the jersey's V.
  loft(
    Body,
    layer ? Shirt : Accent,
    sections,
    [
      [1.026, 0.091, 0.088, 0, 0, 0.82],
      [1.043, 0.07, 0.07],
    ],
    {
      open: true,
      shape(p, a) {
        p[1] -= collar * Math.max(0, Math.cos(a)) ** 3;
      },
    },
  );

  if (hoodie) {
    loft(Body, Shirt, detailed ? 10 : 6, [
      [0.812, 0.071, 0.045, 0, -0.092, 0.62],
      [0.954, 0.143, 0.087, 0, -0.064, 0.82],
      [1.065, 0.116, 0.093, 0, -0.048],
      [1.09, 0.083, 0.067, 0, -0.045, 0.82],
    ]);
  }
  const front = (height: number, dx: number): Point => {
    const next = rows.findIndex(([h]) => h >= height);
    const [y, w, d, , offset] = rows[next - 1],
      [top, u, r, , center] = rows[next];
    const t = (height - y) / (top - y);
    const across = dx / (w + (u - w) * t);
    const face =
      Math.sqrt(Math.max(0, 1 - across * across)) * (d + (r - d) * t) +
      (offset ?? 0) * (1 - t) +
      (center ?? 0) * t;
    return [dx, height, face + 0.007];
  };
  if (detailed) {
    if (style.shirt === "jersey" || jacket) {
      const width = jacket ? 0.01 : 0.007;
      const heights = [0.537, 0.573, 0.688, 0.787, 0.857, 0.953, 1.033 - collar];
      ribbon(
        Body,
        Accent,
        heights.map((y) => [front(y, -width), front(y, width)]),
      );
      const seam = (y: number, x: number): Point => {
        const point = front(y, x);
        point[2] += 0.004;
        return point;
      };
      if (jacket) {
        ribbon(
          Body,
          Fixed,
          heights.map((y) => [seam(y, -0.003), seam(y, 0.003)]),
          0x383a40,
        );
        for (const s of [-1, 1])
          ribbon(
            Body,
            Accent,
            [0.615, 0.677, 0.724].map((y) => {
              const x = s * (0.067 + (y - 0.615) * 0.36);
              return [front(y, x - 0.004), front(y, x + 0.004)];
            }),
          );
      } else {
        for (const y of [0.605, 0.687, 0.775, 0.859, 0.935])
          patch(
            Body,
            Fixed,
            Array.from({ length: 6 }, (_, i) =>
              seam(y + 0.005 * Math.cos((i * Math.PI) / 3), 0.005 * Math.sin((i * Math.PI) / 3)),
            ),
            0x726f66,
          );
      }
    }
    if (hoodie) {
      const pocket: [Point, Point][] = [
        [front(0.557, -0.107), front(0.557, 0.107)],
        [front(0.609, -0.105), front(0.609, 0.105)],
        [front(0.68, -0.062), front(0.68, 0.062)],
      ];
      for (const s of [-1, 1])
        ribbon(
          Body,
          Shirt,
          pocket.map((pair) => [s < 0 ? pair[0] : pair[1], front(pair[0][1], 0)]),
          0xe6e6e6,
        );
      for (const s of [-1, 1])
        ribbon(
          Body,
          Fixed,
          [0.853, 0.941, 1.001].map((y) => [
            front(y, s * 0.038 - 0.002),
            front(y, s * 0.038 + 0.002),
          ]),
          0xd5cfbb,
        );
    }
  }
  // A sewn diamond crest and two contrasting bars read at plate-camera scale.
  if (style.team !== "neutral" || style.shirt === "jersey") {
    const cx = 0.076,
      cy = 0.879;
    const emblem = (dx: number, dy: number): Point => {
      const [x, y, z] = front(cy + dy, cx + dx);
      return [x, y, z + 0.006];
    };
    patch(Body, trim, [emblem(-0.039, 0), emblem(0, -0.045), emblem(0.039, 0), emblem(0, 0.045)]);
    if (detailed) {
      for (const offset of [-0.009, 0.009]) {
        const mark = (dx: number, dy: number): Point => {
          const [x, y, z] = emblem(dx, dy + offset + (style.team === "away" ? -dx : dx) * 0.35);
          return [x, y, z + 0.007];
        };
        patch(
          Body,
          Fixed,
          [mark(-0.019, -0.004), mark(0.019, -0.004), mark(0.019, 0.004), mark(-0.019, 0.004)],
          0xf3ecd8,
        );
      }
    }
  }
  for (const s of [-1, 1]) {
    arm(m, s, bulk);
    legs(m, s, bulk);
  }
}
