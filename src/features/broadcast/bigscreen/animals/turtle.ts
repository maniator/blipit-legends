import { bend, blob, fill, ink, oval, type Part, stroke, within } from "../paint";
import { INK } from "../paint";
import { eye, leg, type Pose, swing } from "./anatomy";

const SKIN = "#ffd43b";
const SKIN_SHADE = "#e0a512";
const SHELL = "#17a34a";
const SHELL_SHADE = "#0c7434";
const SHELL_LIGHT = "#5ee07f";
const BAND = "#f2301f";

export const drawTurtle = (g: CanvasRenderingContext2D, pose: Pose): void => {
  const limb = (x: number, offset: number, color: string): Part[] =>
    leg(pose, {
      hip: [x, -28],
      offset,
      color,
      thick: 20,
      reach: 22,
      lift: 14,
      foot: { color, rx: 14, ry: 8 },
    });
  const wave = swing(pose.phase, 0.1) * 8 * pose.effort;
  ink(g, [...limb(-116, 0.4, SKIN_SHADE), ...limb(-62, 0.9, SKIN_SHADE)]);
  ink(g, [
    { trace: blob([-140, -34], [-168, -26], [-142, -18]), color: SKIN },
    ...limb(-126, 0, SKIN),
    ...limb(-72, 0.5, SKIN),
    { trace: bend([-66, -38], [-36, -36], [-34, -70]), color: SKIN, line: 24 },
  ]);

  const dome = blob(
    [-156, -28],
    [-154, -86],
    [-122, -122],
    [-74, -120],
    [-46, -82],
    [-44, -28],
    [-100, -22],
  );
  ink(g, [
    { trace: dome, color: SHELL },
    { trace: bend([-150, -34], [-98, -22], [-48, -34]), color: SKIN, line: 11 },
  ]);
  within(g, dome, () => {
    fill(g, SHELL_LIGHT, oval(-106, -100, 32, 9, -0.12));
    for (const [x, y, r] of [
      [-128, -62, 15],
      [-96, -70, 18],
      [-65, -62, 14],
    ] as const) {
      fill(g, SHELL_SHADE, oval(x, y, r, r * 0.95));
      fill(g, SHELL_LIGHT, oval(x - 1, y - 3, r * 0.6, r * 0.5));
    }
  });
  stroke(g, INK, 21, bend([-150, -34], [-98, -22], [-48, -34]));
  stroke(g, SKIN, 11, bend([-150, -34], [-98, -22], [-48, -34]));

  ink(g, [
    {
      trace: blob([-62, -90], [-46, -118], [-12, -112], [4, -90], [-4, -66], [-46, -64]),
      color: SKIN,
    },
  ]);
  ink(
    g,
    [
      { trace: bend([-52, -104], [-76, -108 + wave], [-90, -96 - wave]), color: BAND, line: 9 },
      { trace: bend([-54, -101], [-34, -112], [-12, -106]), color: BAND, line: 11 },
    ],
    4,
  );
  eye(g, [-24, -90], 9.5, pose);
  stroke(g, INK, 4.5, bend([-32, -73], [-16, pose.happy ? -60 : -68], [-3, -79]));
  fill(g, "#ff9d3c", oval(-41, -80, 6, 4.5));
};
