import { MathUtils } from "three";

import { Joint, Tint } from "./fan";
import type { PersonMesh, Point, Ring } from "./personMesh";

const head = Joint.Head;
const { Skin, Hair, Fixed, Team, Accent } = Tint;

function haircut(m: PersonMesh, width: number, depth: number) {
  const { style, detailed, loft, patch, ribbon, noise } = m;
  const curls = style.hair === "curls";
  const bob = style.hair === "bob";
  const long = style.hair === "long";
  const falling = bob || long;
  const fringe = 0.004 + noise(35) * 0.014;
  const partSide = noise(37) > 0.5 ? 1 : -1;
  const sweep = style.hair === "short" ? 0.006 + noise(38) * 0.017 : 0;
  if (style.hair !== "bald") {
    const volume = style.cap ? 1 : curls ? 1.19 : falling ? 1.09 : 1.02;
    const radius = width * 0.092 * volume;
    const r = 0.107 * depth * volume;
    const back = long ? 0.965 : bob ? 1.057 : 1.122;
    const rows: Ring[] = [
      [back, radius, r, 0, -0.004, 0.67],
      [1.265, radius, r, 0, -0.004, 0.95],
      [1.294, radius * 0.7, r * 0.69, -0.004, 0],
      [1.319, radius * 0.25, r * 0.33, -0.006, 0, 0.96],
    ];
    if (detailed) rows.splice(1, 0, [1.202, radius * 1.04, r * 1.03, 0, -0.005, 0.85]);
    else if (style.cap) rows.splice(2);
    loft(head, Hair, detailed ? (curls ? 24 : 18) : 8, rows, {
      open: "bottom",
      shape(p, a, k, color) {
        const front = Math.cos(a);
        const part = detailed
          ? MathUtils.smoothstep(front, 0.18, 0.79)
          : MathUtils.smoothstep(front, 0.01, 0.48);
        const line = 1.235 + fringe * Math.cos(a * 2 + partSide * 1.3) + 0.004 * Math.sin(5 * a);
        if (k === 0) {
          const base =
            back + (falling ? 0.009 * Math.cos(3 * a) : 0.036 * Math.max(front + 0.5, 0));
          p[1] = base + (line - base) * part;
          if (falling) p[2] -= 0.012 * (1 - part);
        } else if (k === 1 && detailed) p[1] = 1.19 + part * 0.061;
        if (curls && !style.cap) {
          const curl = Math.sin(11 * a + 2.73 * k);
          p[0] *= 1 + 0.064 * curl;
          p[1] += 0.008 * curl;
          p[2] *= 1 + 0.051 * curl;
        }
        if (sweep && !style.cap && k >= 2) {
          const volume = sweep * (k - 1) * 0.28;
          p[0] -= partSide * volume;
          p[1] += volume * (1 + partSide * Math.sin(a) * 0.48);
        }
        if (style.cap && p[1] > 1.225) {
          p[1] -= 0.009;
          p[0] *= 0.949;
          p[2] *= 0.953;
        }
        color.multiplyScalar(0.86 + 0.12 * Math.cos((falling ? 8 : 5) * a + k * 0.56));
      },
    });
    // Two separately swept locks carry the fringe forward of the ears.
    if (falling && detailed) {
      for (const s of [-1, 1]) {
        const side = s * radius;
        const near = s === partSide;
        const end = back + 0.018 + (near ? 0 : 0.041);
        loft(
          head,
          Hair,
          6,
          [
            [end, 0.006, 0.008, side * 0.93, 0.06, 0.77],
            [end + 0.039, 0.016, 0.022, side * 0.96, 0.039, 0.93],
            [1.154, 0.015, 0.028, side * 0.855, 0.041],
            [1.212, 0.012, 0.019, side * 0.756, 0.054],
            [1.246, 0.009, 0.014, side * 0.59, 0.062, 0.86],
          ],
          { open: true },
        );
      }
    }
    if (style.hair === "ponytail") {
      loft(head, Hair, detailed ? 8 : 5, [
        [0.981, 0.02, 0.023, 0.034, -0.154, 0.78],
        [1.074, 0.044, 0.048, 0.014, -0.142],
        [1.164, 0.031, 0.035, 0, -0.111, 0.7],
        [1.196, 0.023, 0.036, 0, -0.096],
      ]);
      if (detailed)
        loft(
          head,
          Accent,
          7,
          [
            [1.129, 0.037, 0.041, 0.004, -0.12],
            [1.143, 0.037, 0.041, 0.003, -0.116],
          ],
          { open: true },
        );
    }
  }
  if (!style.cap) return;
  const tint = style.team === "neutral" ? Accent : Team;
  const capWidth = 0.097 * width,
    capDepth = 0.12 * depth;
  loft(
    head,
    tint,
    detailed ? 14 : 8,
    [
      [1.218, capWidth, capDepth, 0, 0, 0.74],
      [1.256, capWidth, capDepth, 0, 0],
      [1.306, capWidth * 0.73, capDepth * 0.71, 0, 0],
      [1.327, capWidth * 0.31, capDepth * 0.3],
    ],
    {
      shape(p, a, k) {
        if (k === 0) p[1] += 0.009 * Math.cos(a);
      },
    },
  );
  const rim: [Point, Point][] = [];
  const sections = detailed ? 10 : 4;
  for (let i = 0; i <= sections; i++) {
    const u = (2 * i) / sections - 1;
    const x = 0.087 * width * u,
      y = 1.23 - 0.014 * u * u;
    rim.push([
      [x, y - 0.014 - 0.005 * u * u, capDepth + 0.071 - 0.057 * u * u],
      [x, y, capDepth * (0.93 - 0.55 * u * u)],
    ]);
  }
  ribbon(head, tint, rim);
  if (detailed) {
    const z = capDepth + 0.002;
    patch(
      head,
      Fixed,
      [
        [-0.014, 1.256, z],
        [0, 1.24, z + 0.002],
        [0.014, 1.256, z],
        [0, 1.274, z - 0.006],
      ],
      0xf4e8cf,
    );
  }
}

type FacePoint = (x: number, y: number, offset?: number) => Point;
function features(m: PersonMesh, front: FacePoint, width: number, eyeY: number) {
  const { style, detailed, noise, patch, ribbon, loft } = m;
  const child = style.age === "child";
  const center = (0.029 + noise(3) * 0.005) * width;
  const senior = style.age === "senior";
  const smile = noise(16) * 0.009;
  for (const side of [-1, 1]) {
    const x = side * center;
    if (style.shades) {
      const lens = (dx: number, dy: number) => front(x + dx, eyeY + dy, 0.016);
      patch(
        head,
        Fixed,
        [
          lens(-0.031, 0.014),
          lens(-0.026, -0.013),
          lens(-0.013, -0.02),
          lens(0.016, -0.02),
          lens(0.026, -0.014),
          lens(0.031, 0.014),
        ],
        0x20242b,
      );
      if (detailed) {
        patch(
          head,
          Fixed,
          [lens(-0.022, 0.01), lens(-0.017, -0.005), lens(-0.009, 0.004), lens(0.011, 0.009)],
          0x506475,
        );
        const edge = side * 0.061;
        ribbon(
          head,
          Fixed,
          [
            [front(edge, eyeY + 0.007, 0.015), front(edge, eyeY + 0.014, 0.015)],
            [
              [side * 0.09 * width, eyeY + 0.006, 0.009],
              [side * 0.09 * width, eyeY + 0.011, 0.009],
            ],
          ],
          0x292323,
        );
      }
    } else {
      const span = (child ? 0.016 : 0.014) * (0.95 + 0.13 * noise(24));
      const h = (senior ? 0.0032 : child ? 0.005 : 0.0044) * (1.08 - 18 * smile);
      if (detailed) {
        const eyelid = (t: number, dy: number, offset = 0.003) =>
          front(x + span * t, eyeY + dy + (0.001 + 0.21 * smile) * t * side, offset);
        const arc = [-1, -0.65, -0.31, 0, 0.31, 0.65, 1];
        patch(
          head,
          Fixed,
          [
            ...arc.map((t) => eyelid(t, h * (1 - t * t))),
            ...arc
              .slice(1, -1)
              .reverse()
              .map((t) => eyelid(t, -h * (1 - t * t) * 0.83)),
          ],
          0xc7b9a8,
        );
        patch(
          head,
          Fixed,
          Array.from({ length: 10 }, (_, i) => {
            const angle = (i * Math.PI) / 5;
            return front(
              x + 0.0056 * Math.sin(angle),
              eyeY + MathUtils.clamp(0.0058 * Math.cos(angle), -h * 0.84, h),
              0.0042,
            );
          }),
          0x2b211d,
        );
        patch(
          head,
          Fixed,
          [
            front(x - 0.003, eyeY, 0.005),
            front(x - 0.001, eyeY, 0.005),
            front(x - 0.001, eyeY + 0.002, 0.005),
            front(x - 0.003, eyeY + 0.002, 0.005),
          ],
          0xb3aca5,
        );
        ribbon(
          head,
          Fixed,
          arc.map((t) => [
            eyelid(t, h * (1 - t * t), 0.005),
            eyelid(t, h * (1 - t * t) + 0.0018 * (1 - 0.62 * t * t), 0.005),
          ]),
          0x412d26,
        );
      } else {
        patch(
          head,
          Fixed,
          [
            front(x - 0.012, eyeY),
            front(x, eyeY - 0.005),
            front(x + 0.012, eyeY),
            front(x, eyeY + 0.004),
          ],
          0x4b352e,
        );
      }
    }
    if (detailed) {
      const y = eyeY + 0.016 + noise(4) * 0.005;
      const thickness = style.sex === "female" ? 0.004 : 0.006;
      ribbon(
        head,
        Hair,
        [-1, -0.65, -0.28, 0.19, 0.42, 0.78, 1].map((t) => {
          const h =
            y +
            (0.002 + noise(25) * 0.004) * Math.cos(t * 2.2) +
            t * side * (noise(26) - 0.5) * 0.006;
          return [
            front(x + 0.02 * t, h, 0.003),
            front(x + 0.02 * t, h + thickness * (1 - 0.49 * t * t), 0.003),
          ];
        }),
        0xbeb1a5,
      );
      loft(head, Skin, 6, [
        [1.133, 0.008, 0.012, side * 0.081 * width, 0.006, 0.78],
        [1.162, 0.014, 0.019, side * 0.084 * width, 0.008, 0.9],
        [1.182, 0.009, 0.012, side * 0.082 * width, 0.005],
      ]);
    }
  }
  if (style.shades)
    patch(
      head,
      Fixed,
      [
        front(-0.011, eyeY + 0.001, 0.018),
        front(0.011, eyeY + 0.001, 0.018),
        front(0.011, eyeY + 0.011, 0.018),
        front(-0.011, eyeY + 0.011, 0.018),
      ],
      0x221e20,
    );
  const mouthWidth = (0.019 + noise(11) * 0.009) * width;
  const expression = 0.0014 + noise(17) * 0.002 + Math.max(0, smile - 0.004) * 1.2;
  const lip = 1.11;
  const mouth = (t: number, h: number, offset = 0.004) =>
    front(t * mouthWidth, lip + (smile - 0.0015) * t * t + h, offset);
  const contour = detailed ? [-1, -0.7, -0.31, 0, 0.31, 0.7, 1] : [-1, 0, 1];
  ribbon(
    head,
    Fixed,
    contour.map((t) => [mouth(t, 0), mouth(t, 0.001 + expression * (1 - t * t))]),
    0x532621,
  );
  if (!detailed) return;
  if (smile > 0.005)
    ribbon(
      head,
      Fixed,
      [-0.8, -0.46, 0, 0.46, 0.8].map((t) => [
        mouth(t, 0.0015, 0.005),
        mouth(t, 0.001 + expression * (1 - t * t), 0.005),
      ]),
      0xdfcebe,
    );
  const nasal = 0.012 + 0.005 * noise(12);
  const tip = front(0, 1.137, child ? 0.008 : 0.014)[2];
  loft(head, Skin, 7, [
    [1.129, nasal * 0.69, 0.007, 0, tip - 0.013, 0.67],
    [1.137, nasal, 0.013, 0, tip - 0.008],
    [1.149, nasal * 0.61, 0.012, 0, tip - 0.01],
    [eyeY + 0.01, 0.006, 0.005, 0, front(0, eyeY)[2] - 0.002],
  ]);
  if (style.beard !== "none") {
    ribbon(
      head,
      Hair,
      [-1, -0.42, 0, 0.42, 1].map((t) => [
        front(t * 0.028, 1.107 + 0.011 * (1 - t * t), 0.007),
        front(t * 0.028, 1.116 + 0.011 * (1 - t * t), 0.006),
      ]),
      0xe7dfcf,
    );
  }
}

export function portrait(m: PersonMesh) {
  const { style, detailed, loft, noise } = m;
  const child = style.age === "child",
    senior = style.age === "senior",
    female = style.sex === "female";
  const width =
    (0.94 + noise(1) * 0.12) *
    (child ? 1.13 : female ? 0.96 : 1) *
    (style.build === "heavy" ? 1.06 : 1);
  const depth = 0.97 + noise(2) * 0.064;
  const jaw = width * (child ? 0.9 : female ? 0.92 : senior ? 0.95 : 1) * (0.95 + 0.11 * noise(5));
  const eyeY = (child ? 1.164 : 1.171) + noise(6) * 0.004;
  const beard = style.beard === "beard";
  const rings: Ring[] = [
    [1.063, 0.034 * jaw, 0.042, 0, 0.047, 0.76],
    [1.086, 0.063 * jaw, 0.078, 0, 0.022, 0.93],
    [1.112, 0.076 * jaw, 0.089, 0, 0.014],
    [1.142, 0.082 * width, 0.092, 0, 0.013],
    [eyeY, 0.083 * width, 0.092, 0, 0.01],
    [1.193, 0.084 * width, 0.098, 0, 0.009],
    [1.23, 0.086 * width, 0.099, 0, 0.004],
    [1.264, 0.079 * width, 0.087, 0, 0.001],
    [1.294, 0.053 * width, 0.065, 0, 0.002],
    [1.307, 0.019 * width, 0.024, 0, 0.004],
  ];
  if (!detailed) {
    rings.splice(9, 1);
    rings.splice(7, 1);
    rings.splice(2, 2);
  }
  for (const r of rings) r[2] *= depth;
  const front: FacePoint = (x, y, offset = 0.002) => {
    const next = rings.findIndex(([level]) => level >= y);
    const [h, w, d, , c = 0] = rings[next - 1],
      [v, b, r, , f = 0] = rings[next];
    const t = (y - h) / (v - h);
    const radius = w + (b - w) * t;
    const face =
      Math.sqrt(Math.max(0, 1 - (x / radius) ** 2)) * (d + (r - d) * t) + c + (f - c) * t;
    return [x, y, face + offset];
  };
  loft(head, Skin, detailed ? 16 : 8, rings, {
    shape(p, a, k, color) {
      if (Math.cos(a) < 0.34) return;
      if (k === 3 && detailed) {
        p[2] += 0.002 * Math.sin(2 * a) ** 2;
        color.g *= 0.93;
        color.b *= 0.91;
      }
      if (Math.abs(p[1] - eyeY) < 0.008 && Math.abs(p[0]) > 0.015) {
        p[2] -= detailed ? 0.003 : 0;
        color.multiplyScalar(senior ? 0.68 : 0.8);
      }
    },
  });
  if (beard) {
    const chin = 1.055 - noise(14) * 0.012;
    loft(
      head,
      Hair,
      detailed ? 12 : 7,
      [
        [chin, 0.031 * jaw, 0.036, 0, 0.049, 0.69],
        [1.071, 0.059 * jaw, 0.061, 0, 0.042, 0.87],
        [1.097, 0.074 * jaw, 0.09, 0, 0.018],
      ],
      {
        open: true,
        shape(p, a, k) {
          if (k === 2) p[1] += 0.039 * Math.sin(a) ** 2;
        },
      },
    );
  }
  features(m, front, width, eyeY);
  haircut(m, width, depth);
}
