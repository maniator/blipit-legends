import { mix } from "./colors";
import { wrap } from "./ease";
import { blob, fill, INK, lettering, oval, polygon, stroke } from "./paint";
import type { Stage } from "./types";

/** Heights on the track picture, as shares of the screen. */
const HILLS = 0.4;
const STANDS = 0.37;
const GRASS = 0.47;
export const RAIL = 0.53;

export const laneY = (stage: Stage, lane: number): number => stage.high * (0.625 + lane * 0.107);

const each = (wide: number, scroll: number, gap: number, draw: (x: number) => void): void => {
  for (let x = -wrap(scroll, gap) - gap; x < wide + gap; x += gap) draw(x);
};

const drawSky = ({ g, wide, high }: Stage, scroll: number): void => {
  const sky = g.createLinearGradient(0, 0, 0, high * HILLS);
  sky.addColorStop(0, "#1287e0");
  sky.addColorStop(1, "#a8e4ff");
  g.fillStyle = sky;
  g.fillRect(0, 0, wide, high);
  each(wide, scroll * 0.06, 360, (x) => {
    fill(g, "#ffffff", oval(x + 120, high * 0.27, 62, 17));
    fill(g, "#ffffff", oval(x + 105, high * 0.235, 32, 21));
    fill(g, "#ffffff", oval(x + 142, high * 0.245, 24, 16));
  });
  each(wide, scroll * 0.14, 420, (x) => {
    fill(g, "#3fae7a", oval(x + 90, high * 0.42, 190, high * 0.13));
    fill(g, "#58c48b", oval(x + 300, high * 0.42, 170, high * 0.09));
  });
};

/** A striped fence of the home colors, with grass in front. */
const drawFence = ({ g, wide, high, frame }: Stage, scroll: number): void => {
  const [primary, secondary] = frame.colors;
  g.fillStyle = primary;
  g.fillRect(0, high * STANDS, wide, high * (GRASS - STANDS) + 2);
  each(wide, scroll * 0.55, 200, (x) => {
    g.fillStyle = mix(primary, "#ffffff", 0.18);
    g.fillRect(x, high * STANDS, 100, high * (GRASS - STANDS) + 2);
    fill(
      g,
      secondary,
      blob(
        [x + 4, high * STANDS - 6],
        [x + 196, high * STANDS - 6],
        [x + 160, high * STANDS + 20],
        [x + 100, high * STANDS + 34],
        [x + 40, high * STANDS + 20],
      ),
    );
  });
  g.fillStyle = "#ffffff";
  g.fillRect(0, high * STANDS - 4, wide, 7);
  g.fillStyle = "#4cbf3f";
  g.fillRect(0, high * GRASS, wide, high * (1 - GRASS));
  each(wide, scroll * 0.8, 240, (x) => {
    g.fillStyle = "#3aa632";
    g.fillRect(x, high * GRASS, 120, high * 0.1);
  });
};

const drawDirt = ({ g, wide, high }: Stage, scroll: number): void => {
  const top = high * (RAIL + 0.02);
  const dirt = g.createLinearGradient(0, top, 0, high);
  dirt.addColorStop(0, "#c07a43");
  dirt.addColorStop(1, "#99552a");
  g.fillStyle = dirt;
  g.fillRect(0, top, wide, high - top);
  g.fillStyle = "rgba(70, 30, 15, 0.28)";
  for (let row = 0; row < 5; row++) {
    const y = high * (0.6 + row * 0.09);
    each(wide, scroll + row * 97, 310 - row * 22, (x) => {
      g.fillRect(x, y, 70 + row * 14, 4 + row);
      g.fillRect(x + 130, y + 11, 26 + row * 6, 3 + row * 0.7);
    });
  }
  // The rail, on its shadow.
  g.fillStyle = "rgba(60, 25, 20, 0.35)";
  g.fillRect(0, top, wide, 9);
  each(wide, scroll, 170, (x) => {
    g.fillStyle = INK;
    g.fillRect(x - 3, high * (RAIL - 0.055), 18, high * 0.08);
    g.fillStyle = "#ffffff";
    g.fillRect(x, high * (RAIL - 0.055), 12, high * 0.075);
  });
  g.fillStyle = INK;
  g.fillRect(0, high * (RAIL - 0.065), wide, 17);
  g.fillStyle = "#ffffff";
  g.fillRect(0, high * (RAIL - 0.065) + 3, wide, 11);
};

/** The checkered line and its sign. `x` is where a nose touches the line. */
const drawFinish = ({ g, high, wide }: Stage, x: number): void => {
  if (x < -300 || x > wide + 300) return;
  const top = high * (RAIL + 0.03);
  const rows = 9;
  const tall = (high - top) / rows;
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < 2; column++) {
      g.fillStyle = (row + column) % 2 ? "#ffffff" : INK;
      g.fillRect(x + column * 24, top + row * tall, 24, tall + 1);
    }
  const post = x + 24;
  stroke(g, INK, 20, polygon([post, high * 0.3], [post, top]));
  stroke(g, "#ffd23f", 11, polygon([post, high * 0.3], [post, top]));
  const sign = polygon(
    [post - 118, high * 0.23],
    [post + 118, high * 0.23],
    [post + 118, high * 0.38],
    [post - 118, high * 0.38],
  );
  stroke(g, INK, 12, sign);
  fill(g, "#ffd23f", sign);
  lettering(g, "FINISH", [post, high * 0.31], { size: 58, room: 220 });
};

/** Everything behind the runners. `scroll` is how far the camera has gone, in stage units. */
export const drawTrack = (stage: Stage, scroll: number, finishX: number): void => {
  drawSky(stage, scroll);
  drawFence(stage, scroll);
  drawDirt(stage, scroll);
  drawFinish(stage, finishX);
};
