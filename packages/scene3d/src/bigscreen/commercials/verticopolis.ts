import { tower, wordmark } from "../../renderer/ballpark/houseSigns";
import { clamp, pop, ramp, smooth } from "../ease";
import { bend, fill, INK, ink, oval, polygon, stroke } from "../paint";
import type { Canvas, Commercial } from "./types";
import { words } from "./words";

const FLOORS = 6;
const TALL = 52;
const LEFT = 58;
const WIDTH = 292;
const GROUND = 392;
const GOLD = "#ffc83d";
/** Who calls down, from which floor and window. */
const TENANTS = [
  { floor: 4, window: 3, says: "HEY!" },
  { floor: 3, window: 2, says: "MY LEGS!" },
  { floor: 1, window: 3, says: "AGAIN?" },
] as const;

const windowAt = (floor: number, i: number): readonly [number, number] => [
  LEFT + 26 + i * 47 + (i > 1 ? 74 : 0),
  GROUND - floor * TALL - 38,
];

const dusk = ({ g, wide, high }: Canvas): void => {
  const sky = g.createLinearGradient(0, 0, 0, high);
  sky.addColorStop(0, "#2b2a6b");
  sky.addColorStop(0.55, "#7d3f86");
  sky.addColorStop(1, "#f58a6c");
  g.fillStyle = sky;
  g.fillRect(0, 0, wide, high);
  tower(g, wide * 0.66, GROUND, 110, 160, "#3d2c66");
  tower(g, wide * 0.92, GROUND, 130, 210, "#3d2c66");
  g.fillStyle = "#241a45";
  g.fillRect(0, GROUND, wide, high);
};

const floorAt = (g: CanvasRenderingContext2D, floor: number, drop: number): void => {
  const y = GROUND - (floor + 1) * TALL - drop;
  g.fillStyle = INK;
  g.fillRect(LEFT - 5, y - 4, WIDTH + 10, TALL + 8);
  g.fillStyle = floor % 2 ? "#5a4a92" : "#66549f";
  g.fillRect(LEFT, y, WIDTH, TALL);
  // The shaft runs up the middle.
  g.fillStyle = "#1f1838";
  g.fillRect(LEFT + 122, y, 48, TALL);
  for (let i = 0; i < 4; i++) {
    const [x, top] = windowAt(floor, i);
    g.fillStyle = GOLD;
    g.fillRect(x - 6, top - drop, 32, 26);
  }
};

const tenant = (g: CanvasRenderingContext2D, floor: number, window: number, up: number): void => {
  if (up <= 0) return;
  const [x, top] = windowAt(floor, window);
  g.save();
  g.beginPath();
  g.rect(x - 6, top, 32, 26);
  g.clip();
  const y = top + 36 - up * 20;
  fill(g, INK, oval(x + 10, y, 12, 13));
  fill(g, "#e9b48c", oval(x + 10, y, 9.5, 10.5));
  fill(g, INK, oval(x + 7, y - 2, 1.6));
  fill(g, INK, oval(x + 13, y - 2, 1.6));
  fill(g, INK, oval(x + 10, y + 4, 3, 2.4));
  g.restore();
};

const bubble = (
  g: CanvasRenderingContext2D,
  text: string,
  [x, y]: readonly [number, number],
  /** The window it comes from. */
  [tipX, tipY]: readonly [number, number],
  grown: number,
): void => {
  if (grown <= 0) return;
  g.save();
  g.translate(tipX, tipY);
  g.scale(pop(grown), pop(grown));
  g.translate(-tipX, -tipY);
  ink(g, [
    { trace: polygon([tipX, tipY], [x - 58, y - 12], [x - 54, y + 14]), color: "#ffffff" },
    { trace: oval(x, y, 92, 34), color: "#ffffff" },
  ], 4); // prettier-ignore
  g.font = "900 34px 'Liberation Sans', Arial, Helvetica, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = INK;
  g.fillText(text, x, y + 2, 150);
  g.restore();
};

/** "Build a tower, one floor at a time." "What if the elevator breaks?" "Then you hear from the tenants." */
export const drawVerticopolis: Commercial = (canvas, time, { asks, answers, punch }) => {
  const { g, wide, high } = canvas;
  dusk(canvas);
  for (let floor = 0; floor < FLOORS; floor++) {
    const lands = 0.35 + floor * 0.36;
    if (time < lands - 0.3) break;
    floorAt(g, floor, (1 - smooth(ramp(time, lands - 0.3, lands))) * 130);
  }
  // The elevator rides until the question, then hangs crooked between two floors.
  const broken = smooth(ramp(time, asks + 0.3, asks + 0.8));
  const climb = ramp(Math.min(time, asks + 0.3), 2.3, 3.8);
  const y = GROUND - 26 - climb * TALL * 2.6;
  if (time > 2.3) {
    stroke(g, "#8d86ad", 3, bend([LEFT + 146, GROUND - FLOORS * TALL], [LEFT + 146, y - 40], [LEFT + 146, y - 20])); // prettier-ignore
    g.save();
    g.translate(LEFT + 146, y);
    g.rotate(broken * 0.2);
    ink(g, [{ trace: polygon([-18, -21], [18, -21], [18, 21], [-18, 21]), color: broken > 0.5 ? "#e2574c" : "#dfe6ee" }], 3); // prettier-ignore
    stroke(g, INK, 3, bend([0, -20], [0, 0], [0, 20]));
    g.restore();
  }
  TENANTS.forEach(({ floor, window, says }, i) => {
    const starts = punch - 0.3 + i * 0.4;
    tenant(g, floor, window, smooth(ramp(time, starts, starts + 0.25)));
    const [x, top] = windowAt(floor, window);
    const at = [wide * (0.63 + (i % 2) * 0.2), 170 + i * 66] as const;
    bubble(g, says, at, [x + 30, top + 13], clamp((time - starts - 0.15) * 4));
  });
  wordmark(g, wide * 0.05, high - 10, wide * 0.42, "#ffffff", GOLD);
  const place = { at: [(LEFT + WIDTH + wide) / 2 + 4, 76] as const, room: wide - LEFT - WIDTH - 30, size: 62 }; // prettier-ignore
  if (time < asks) words(canvas, ["ONE FLOOR", "AT A TIME."], time - 1.6, place);
  else if (time < answers) words(canvas, ["ELEVATOR", "BROKEN?"], time - asks - 0.2, place);
  else words(canvas, ["YOU'LL HEAR", "ABOUT IT."], time - answers, { ...place, color: GOLD });
};
