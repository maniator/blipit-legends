import { bend, blob, fill, ink, oval, type Part, within } from "../paint";
import { eye, leg, type Pose, swing } from "./anatomy";

const FEATHER = "#ffffff";
const SHADE = "#c9d6ee";
const ORANGE = "#ff8a1f";
const SCARF = "#8b2be2";

export const drawGoose = (g: CanvasRenderingContext2D, pose: Pose): void => {
  const limb = (x: number, offset: number, color: string): Part[] =>
    leg(pose, {
      hip: [x, -40],
      offset,
      color,
      thick: 9,
      reach: 30,
      lift: 26,
      foot: { color, rx: 16, ry: 6 },
    });
  const beat = swing(pose.phase * 2) * pose.effort;
  const wave = swing(pose.phase, 0.3) * 9 * pose.effort;
  const honk = 5 + 5 * Math.max(0, swing(pose.phase * 0.5)) * (pose.happy ? 2 : 1);
  ink(g, limb(-76, 0.5, "#d96a08"));

  const body = blob(
    [-168, -96],
    [-128, -80],
    [-84, -92],
    [-40, -78],
    [-42, -34],
    [-96, -22],
    [-140, -46],
  );
  ink(g, [
    ...limb(-88, 0, ORANGE),
    { trace: body, color: FEATHER },
    { trace: bend([-62, -62], [-30, -84], [-44, -126]), color: FEATHER, line: 24 },
    { trace: oval(-40, -134, 21, 18), color: FEATHER },
  ]);
  within(g, body, () => fill(g, SHADE, oval(-92, -24, 62, 17, 0.05)));

  const wing = blob(
    [-64, -76],
    [-112, -84 - beat * 30],
    [-150, -70 - beat * 52],
    [-118, -48 - beat * 16],
    [-76, -44],
  );
  ink(g, [{ trace: wing, color: SHADE }]);
  within(g, wing, () => fill(g, FEATHER, oval(-88, -72 - beat * 14, 38, 16, 0.1 + beat * 0.4)));

  ink(
    g,
    [
      { trace: bend([-58, -100], [-88, -108 + wave], [-112, -100 - wave]), color: SCARF, line: 13 },
      { trace: bend([-58, -98], [-44, -90], [-30, -98]), color: SCARF, line: 15 },
    ],
    4,
  );
  ink(
    g,
    [
      {
        trace: blob([-28, -130], [-20, -122], [-4, -122 + honk], [-22, -114 + honk]),
        color: "#d96a08",
      },
      { trace: blob([-30, -148], [-14, -142], [6, -129], [-14, -126], [-30, -124]), color: ORANGE },
    ],
    4,
  );
  eye(g, [-40, -139], 8.5, pose);
};
