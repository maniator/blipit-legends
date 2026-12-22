import { bend, blob, fill, ink, oval, type Part, polygon, stroke, within } from "../paint";
import { INK } from "../paint";
import { eye, leg, type Pose, swing } from "./anatomy";

const COAT = "#3d7bea";
const SHADE = "#2857b8";
const CREAM = "#fff1d6";

export const drawBulldog = (g: CanvasRenderingContext2D, pose: Pose): void => {
  const limb = (x: number, offset: number, color: string): Part[] =>
    leg(pose, {
      hip: [x, -36],
      offset,
      color,
      thick: 19,
      reach: 25,
      lift: 17,
      foot: { color: color === COAT ? CREAM : "#d8c6a6", rx: 14, ry: 8 },
    });
  const flap = swing(pose.phase, 0.2) * 7 * pose.effort;
  ink(g, [...limb(-104, 0.1, SHADE), ...limb(-48, 0.6, SHADE)]);

  const body = blob(
    [-146, -50],
    [-128, -90],
    [-78, -84],
    [-26, -96],
    [-22, -30],
    [-80, -18],
    [-138, -20],
  );
  ink(g, [
    { trace: blob([-128, -66], [-146, -92], [-152, -74], [-138, -54]), color: COAT },
    { trace: body, color: COAT },
    ...limb(-116, 0, COAT),
    ...limb(-60, 0.5, COAT),
  ]);
  within(g, body, () => {
    fill(g, SHADE, oval(-90, -14, 62, 16));
    fill(g, CREAM, oval(-28, -36, 20, 28));
    fill(g, "#7fabff", oval(-100, -78, 24, 6, -0.05));
  });

  stroke(g, INK, 21, bend([-70, -94], [-72, -58], [-46, -42]));
  stroke(g, "#e11d2e", 12, bend([-70, -94], [-72, -58], [-46, -42]));
  for (const [x, y] of [
    [-71, -84],
    [-66, -64],
    [-54, -49],
  ] as const)
    fill(g, "#ffd23f", oval(x, y, 4.5));

  // The tongue streams out behind the jowls.
  ink(
    g,
    [{ trace: bend([-30, -52], [-48, -42 + flap], [-62, -46 - flap]), color: "#ff6f91", line: 11 }],
    4,
  );
  const head = blob([-72, -84], [-62, -122], [-16, -120], [-4, -92], [-8, -58], [-54, -52]);
  const jaw = pose.happy ? 8 : 0;
  ink(g, [
    { trace: blob([-66, -106], [-80, -128 + flap * 0.4], [-60, -136], [-46, -114]), color: SHADE },
    { trace: head, color: COAT },
    { trace: oval(-24, -53 + jaw, 23, 13, -0.06), color: pose.happy ? "#d92b4b" : CREAM },
  ]);
  ink(
    g,
    [
      {
        trace: blob([-50, -74], [-24, -92], [4, -80], [6, -58], [-18, -66], [-46, -52]),
        color: CREAM,
      },
    ],
    4,
  );
  // The underbite.
  for (const x of [-31, -9])
    ink(
      g,
      [
        {
          trace: polygon([x - 5, -58 + jaw], [x, -73 + jaw], [x + 5, -58 + jaw]),
          color: "#ffffff",
        },
      ],
      2,
    );
  stroke(g, INK, 3.5, bend([-16, -80], [-16, -72], [-18, -68]));
  fill(g, INK, oval(-8, -84, 11, 8));
  fill(g, "#8c86a8", oval(-11, -87, 3.5, 2));
  eye(g, [-34, -96], 10, pose);
  if (!pose.happy) stroke(g, INK, 6, bend([-48, -113], [-34, -112], [-22, -103]));
};
