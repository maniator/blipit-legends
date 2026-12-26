import { bend, blob, fill, ink, oval, type Part, polygon, stroke, within } from "../paint";
import { INK } from "../paint";
import { eye, leg, type Pose, swing } from "./anatomy";

const FUR = "#ff4f9a";
const SHADE = "#cc2470";
const SOFT = "#ffd3e6";

export const drawRabbit = (g: CanvasRenderingContext2D, pose: Pose): void => {
  const front = (x: number, offset: number, color: string): Part[] =>
    leg(pose, {
      hip: [x, -40],
      offset,
      color,
      thick: 13,
      reach: 32,
      lift: 18,
      foot: { color: color === FUR ? SOFT : "#e39bbc", rx: 11, ry: 7 },
    });
  const back = (x: number, offset: number, color: string): Part[] =>
    leg(pose, {
      hip: [x, -36],
      offset,
      color,
      thick: 20,
      reach: 36,
      lift: 20,
      foot: { color: color === FUR ? SOFT : "#e39bbc", rx: 22, ry: 7 },
    });
  const flop = swing(pose.phase, 0.15) * 10 * pose.effort;
  // Ears stand up at rest and stream back at full speed.
  const sweep = pose.effort * 46;
  const ear = (x: number, color: string): Part => ({
    trace: blob(
      [x + 9, -112],
      [x - 14 - sweep * 0.5, -158 + sweep * 0.5 + flop],
      [x - 14 - sweep * 1.5, -196 + sweep * 1.2 + flop],
      [x - 30 - sweep * 1.1, -160 + sweep * 0.9 + flop],
      [x - 16, -110],
    ),
    color,
  });
  ink(g, [...back(-104, 0.08, SHADE), ...front(-50, 0.58, SHADE), ear(-22, SHADE)]);
  ink(g, [{ trace: oval(-142, -62, 16, 15), color: "#ffffff" }]);

  const body = blob(
    [-140, -44],
    [-128, -88],
    [-84, -84],
    [-36, -84],
    [-32, -40],
    [-80, -26],
    [-128, -20],
  );
  ink(g, [
    { trace: body, color: FUR },
    { trace: oval(-110, -48, 26, 24), color: FUR },
    ...back(-112, 0, FUR),
    ...front(-56, 0.5, FUR),
  ]);
  within(g, body, () => {
    fill(g, SOFT, oval(-52, -36, 32, 14, -0.2));
    fill(g, "#ff97c4", oval(-98, -76, 22, 6, -0.05));
  });

  ink(g, [
    { trace: blob([-22, -72], [-13, -56], [-7, -72]), color: "#ffffff" },
    {
      trace: blob([-66, -92], [-54, -122], [-16, -122], [4, -90], [-10, -66], [-54, -64]),
      color: FUR,
    },
    ear(-40, FUR),
  ]);
  const inner = ear(-40, SOFT);
  within(g, inner.trace, () =>
    stroke(
      g,
      SOFT,
      9,
      bend(
        [-46, -118],
        [-58 - sweep * 0.6, -148 + sweep * 0.55 + flop],
        [-58 - sweep, -166 + sweep + flop],
      ),
    ),
  );
  fill(g, SOFT, oval(-16, -80, 16, 11, -0.1));
  fill(g, "#ffffff", polygon([-20, -72], [-8, -73], [-10, -59], [-19, -58]));
  stroke(g, INK, 3, polygon([-20, -72], [-8, -73], [-10, -59], [-19, -58]));
  stroke(g, INK, 4, bend([-34, -76], [-20, -68], [-4, -78]));
  fill(g, INK, oval(-5, -90, 7, 5.5));
  eye(g, [-30, -97], 10, pose);
};
