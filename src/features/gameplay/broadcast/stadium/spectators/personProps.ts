import { Joint, Tint } from "./fan";
import type { PersonMesh, Point } from "./personMesh";

const { Prop, Sign } = Joint;
const { Fixed, Team, Accent } = Tint;
const cream = 0xfff4d7;

function poster(m: PersonMesh) {
  const { patch, ribbon, style, noise } = m;
  // A millimetre of separation rounds to the same depth as the paper
  // from the pitching camera. Keep the marker strokes legible as fans lift.
  const card = (x: number, y: number, z = 0.016): Point => [
    x,
    y + 0.016 * x * (noise(44) - 0.5),
    z,
  ];
  patch(
    Sign,
    Fixed,
    [card(-0.233, -0.12, 0), card(0.227, -0.126, 0), card(0.236, 0.12, 0), card(-0.23, 0.126, 0)],
    cream,
  );
  const ink = style.team === "neutral" ? Fixed : Team;
  const stripe = (x: number, y: number, w: number, h: number) => {
    patch(
      Sign,
      ink,
      [card(x, y), card(x + w, y), card(x + w - 0.004, y + h), card(x - 0.004, y + h)],
      0x542434,
    );
  };
  // A broad marker pen, with the paper edge and lettering slightly askew.
  if (noise(45) < 0.5) {
    stripe(-0.166, -0.039, 0.16, 0.025);
    stripe(-0.158, 0.02, 0.16, 0.025);
    for (const x of [-0.137, -0.072])
      patch(
        Sign,
        ink,
        [card(x, -0.075), card(x + 0.025, -0.075), card(x + 0.052, 0.078), card(x + 0.027, 0.078)],
        0x542434,
      );
    stripe(0.068, -0.074, 0.043, 0.142);
    stripe(0.032, -0.078, 0.12, 0.025);
    patch(
      Sign,
      ink,
      [card(0.02, 0.021), card(0.105, 0.05), card(0.108, 0.083), card(0.019, 0.054)],
      0x542434,
    );
  } else {
    stripe(-0.173, -0.072, 0.029, 0.144);
    stripe(-0.162, 0.047, 0.117, 0.027);
    stripe(-0.157, -0.072, 0.11, 0.028);
    stripe(-0.078, -0.055, 0.03, 0.063);
    stripe(-0.111, -0.013, 0.061, 0.024);
    const ring: [Point, Point][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i * Math.PI) / 4;
      ring.push([
        card(0.048 + 0.069 * Math.sin(a), 0.079 * Math.cos(a)),
        card(0.048 + 0.039 * Math.sin(a), 0.051 * Math.cos(a)),
      ]);
    }
    ribbon(Sign, ink, ring, 0x542434);
    stripe(0.148, -0.019, 0.028, 0.103);
    stripe(0.145, -0.073, 0.03, 0.029);
  }
  if (m.detailed) {
    for (const s of [-1, 1])
      patch(Sign, Accent, [
        card(-0.191, s * 0.098),
        card(0.191, s * 0.097),
        card(0.193, s * 0.105),
        card(-0.19, s * 0.107),
      ]);
  }
}

function foamFinger(m: PersonMesh) {
  const { loft, patch, detailed } = m;
  // Split the silhouette at the knuckle. The index rises above a folded fist.
  loft(Prop, Team, detailed ? 8 : 5, [
    [-0.061, 0.073, 0.031, 0, 0, 0.78],
    [0.041, 0.096, 0.04],
    [0.111, 0.084, 0.038],
    [0.128, 0.063, 0.029],
  ]);
  loft(Prop, Team, detailed ? 8 : 5, [
    [0.083, 0.039, 0.031, -0.038],
    [0.289, 0.034, 0.027, -0.038],
    [0.308, 0.023, 0.019, -0.038],
  ]);
  if (!detailed) return;
  for (const side of [-1, 1]) {
    const z = side * 0.041;
    patch(
      Prop,
      Fixed,
      [
        [-0.017, 0.004, z],
        [0.013, 0.004, z],
        [0.013, 0.093, z],
        [-0.026, 0.072, z],
        [-0.024, 0.055, z],
        [-0.017, 0.06, z],
      ],
      cream,
    );
    patch(
      Prop,
      Fixed,
      [
        [-0.04, 0.003, z],
        [0.037, 0.003, z],
        [0.037, 0.017, z],
        [-0.04, 0.017, z],
      ],
      cream,
    );
  }
}

function snack(m: PersonMesh, popcorn: boolean) {
  const { detailed, loft } = m;
  const width = popcorn ? 0.066 : 0.044;
  const sides = detailed ? 12 : 6;
  loft(
    Prop,
    Fixed,
    sides,
    [
      [-0.074, width * 0.7, width * 0.7, 0, 0, 0.79],
      [0.072, width, width],
    ],
    {
      color: popcorn ? 0xf0c680 : 0xd34a39,
      shape(_p, a, _row, color) {
        if (popcorn && Math.cos(a * 6) < 0) color.setHex(0xa92e23);
      },
    },
  );
  if (popcorn) {
    loft(
      Prop,
      Fixed,
      detailed ? 14 : 6,
      [
        [0.063, 0.065, 0.065],
        [0.094, 0.057, 0.055],
        [0.111, 0.029, 0.029],
      ],
      {
        color: 0xffebbd,
        shape(p, a, k, color) {
          if (k > 0) {
            p[1] += 0.009 * Math.cos(5 * a + 2 * k);
            color.multiplyScalar(0.83 + 0.16 * Math.cos(7 * a));
          }
        },
      },
    );
    if (detailed)
      for (let i = 0; i < 6; i++) {
        const x = 0.044 * Math.cos(i * 1.05),
          z = 0.044 * Math.sin(i * 1.05);
        loft(
          Prop,
          Fixed,
          5,
          [
            [0.087, 0.018, 0.02, x, z],
            [0.107 + 0.009 * m.noise(74 + i), 0.009, 0.011, x, z],
          ],
          { color: cream },
        );
      }
  } else {
    loft(
      Prop,
      Fixed,
      sides,
      [
        [0.067, 0.046, 0.046],
        [0.079, 0.046, 0.046],
      ],
      { color: 0xf0eeeb },
    );
    if (detailed) {
      loft(
        Prop,
        Team,
        10,
        [
          [-0.021, 0.038, 0.038],
          [0.014, 0.041, 0.041],
        ],
        { open: true },
      );
      loft(
        Prop,
        Fixed,
        5,
        [
          [0.078, 0.004, 0.004],
          [0.142, 0.004, 0.004, 0.01],
        ],
        { color: 0xedede8 },
      );
    }
  }
}

function phone(m: PersonMesh) {
  const { patch, ribbon } = m;
  const panel = (w: number, h: number, z: number): Point[] => [
    [-w, -h, z],
    [w, -h, z],
    [w, h, z],
    [-w, h, z],
  ];
  const front = panel(0.034, 0.068, 0.006);
  const back = panel(0.034, 0.068, -0.006);
  patch(Prop, Fixed, front, 0x292c32);
  patch(Prop, Fixed, back, 0x17171d);
  ribbon(
    Prop,
    Fixed,
    [0, 1, 2, 3, 0].map((i) => [front[i], back[i]]),
    0x41454b,
  );
  if (m.detailed) {
    patch(Prop, Fixed, panel(0.03, 0.06, -0.007), 0x90b8c5);
    patch(
      Prop,
      Fixed,
      [
        [-0.029, 0.038, 0.007],
        [-0.007, 0.038, 0.007],
        [-0.007, 0.061, 0.007],
        [-0.029, 0.061, 0.007],
      ],
      0x08090b,
    );
  }
}

function glove(m: PersonMesh) {
  const { loft, detailed } = m;
  const leather = 0xac6737;
  loft(
    Prop,
    Fixed,
    detailed ? 10 : 6,
    [
      [-0.07, 0.042, 0.036],
      [0.012, 0.084, 0.052],
      [0.083, 0.086, 0.039, 0, 0.022],
    ],
    { color: leather },
  );
  if (detailed) {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.041;
      loft(
        Prop,
        Fixed,
        6,
        [
          [0.029, 0.023, 0.041, x, 0.009, 0.86],
          [0.104, 0.024, 0.034, x * 1.1, 0.028],
          [0.143 - Math.abs(x) * 0.38, 0.012, 0.013, x * 1.12, 0.041],
        ],
        { color: leather },
      );
    }
    loft(
      Prop,
      Fixed,
      6,
      [
        [-0.031, 0.029, 0.04, -0.039],
        [0.044, 0.028, 0.041, -0.085, 0.045],
        [0.072, 0.017, 0.02, -0.09, 0.068],
      ],
      { color: 0x834722 },
    );
  }
}

export function accessory(m: PersonMesh) {
  switch (m.style.prop) {
    case "none":
      return;
    case "drink":
      return snack(m, false);
    case "popcorn":
      return snack(m, true);
    case "foam":
      return foamFinger(m);
    case "phone":
      return phone(m);
    case "glove":
      return glove(m);
    case "sign":
      return poster(m);
  }
}
