import { clamp, ramp, smooth } from "../ease";
import { bend, blob, fill, INK, ink, lettering, oval, polygon, stroke } from "../paint";
import type { Canvas, Commercial } from "./types";
import { words } from "./words";

const WALL = "#bfe3e6";
const TEAL = "#20798b";
const DARK = "#12505d";
const COPPER = "#d98a4a";
const WATER = "#3f9fe0";
const SKIN = "#e9b48c";

const FLOOR = 352;
const PLUMBER = 178;
/** Where the pipe behind the plumber gives way. */
const LEAK = [560, 214] as const;

const room = ({ g, wide, high }: Canvas, leaking: number, time: number): void => {
  g.fillStyle = WALL;
  g.fillRect(0, 0, wide, high);
  g.fillStyle = "#a9d6da";
  for (let y = 40; y < FLOOR; y += 52) g.fillRect(0, y, wide, 5);
  const [x, y] = LEAK;
  ink(g, [
    { trace: bend([x, -20], [x, 80], [x, y]), color: COPPER, line: 26 },
    { trace: bend([x, y], [x, 300], [x, 420]), color: COPPER, line: 26 },
    { trace: bend([x, y], [wide * 0.85, y], [wide + 30, y]), color: COPPER, line: 26 },
    { trace: oval(x, y, 24), color: "#b96c31" },
  ]);
  if (leaking <= 0) return;
  // One steady arc of water with a shimmer along it, and no spray.
  const reach = 120 * leaking;
  const land = 420;
  stroke(g, WATER, 20 * leaking, bend([x - 18, y], [x - reach, y - 40], [x - reach - 16, land]));
  g.setLineDash([26, 34]);
  g.lineDashOffset = -time * 90;
  stroke(g, "#d3efff", 6 * leaking, bend([x - 18, y], [x - reach, y - 40], [x - reach - 16, land]));
  g.setLineDash([]);
};

const plumber = (g: CanvasRenderingContext2D, lift: number, wave: number): void => {
  g.save();
  g.translate(PLUMBER, FLOOR + 60 - lift);
  ink(g, [
    { trace: blob([-78, 60], [-80, -70], [-34, -104], [34, -104], [80, -70], [78, 60]), color: "#f4f4ef" }, // prettier-ignore
    { trace: blob([-50, 60], [-48, -60], [48, -60], [50, 60]), color: TEAL },
    { trace: bend([-40, -56], [-38, -90], [-34, -100]), color: TEAL, line: 15 },
    { trace: bend([40, -56], [38, -90], [34, -100]), color: TEAL, line: 15 },
  ]);
  ink(g, [
    { trace: oval(0, -156, 52, 56), color: SKIN },
    { trace: blob([-58, -172], [-54, -220], [0, -232], [54, -220], [58, -172], [0, -184]), color: TEAL }, // prettier-ignore
    { trace: blob([-60, -178], [-10, -188], [44, -180], [30, -164], [-52, -164]), color: DARK },
  ]);
  for (const side of [-1, 1]) fill(g, INK, oval(side * 17 - 4, -148, 5, 7));
  // The mustache does the smiling.
  ink(g, [{ trace: blob([-4, -128], [-38, -126], [-34, -108], [-4, -116], [26, -108], [30, -126]), color: "#7a4a22" }], 4); // prettier-ignore
  // The phone never leaves the ear.
  ink(g, [
    { trace: bend([76, -52], [122, -84], [66, -134]), color: "#f4f4ef", line: 28 },
    { trace: bend([56, -184], [82, -150], [48, -114]), color: "#e23d33", line: 19 },
    { trace: oval(64, -140, 16), color: SKIN },
    { trace: bend([-74, -54], [-128, -60 - wave * 20], [-120, -110 - wave * 14]), color: "#f4f4ef", line: 28 }, // prettier-ignore
    { trace: oval(-120, -124 - wave * 14, 17), color: SKIN },
  ]);
  g.restore();
};

const flood = ({ g, wide, high }: Canvas, level: number, time: number): void => {
  if (level <= 0) return;
  const top = high - level;
  g.beginPath();
  g.moveTo(0, high);
  for (let x = 0; x <= wide + 16; x += 16) g.lineTo(x, top + Math.sin(x * 0.026 + time * 1.7) * 6);
  g.lineTo(wide + 16, high);
  g.closePath();
  g.fillStyle = "rgba(63,159,224,0.86)";
  g.fill();
  g.strokeStyle = "#d3efff";
  g.lineWidth = 5;
  g.stroke();
};

const duck = (g: CanvasRenderingContext2D, x: number, y: number): void => {
  g.save();
  g.translate(x, y);
  ink(g, [
    { trace: blob([-36, -24], [-4, -14], [34, -22], [26, 8], [-26, 8]), color: "#ffd23f" },
    { trace: oval(20, -36, 17), color: "#ffd23f" },
    { trace: polygon([34, -40], [52, -34], [34, -28]), color: "#f0812b" },
  ], 4); // prettier-ignore
  fill(g, INK, oval(24, -40, 3));
  g.restore();
};

/** "We answer the phone." "Do they fix the pipes?" "One thing at a time, Jim." */
export const drawBrightwater: Commercial = (canvas, time, { asks, answers, punch }) => {
  const { g, wide, high } = canvas;
  const leaking = smooth(ramp(time, asks, asks + 0.6));
  const rise = smooth(ramp(time, asks + 0.4, answers + 0.9));
  const float = smooth(ramp(time, answers, punch + 0.6));
  room(canvas, leaking, time);
  // Up they go with the water, still talking.
  plumber(g, float * 34, Math.sin(clamp(time, 0, 40) * 2) * 0.5);
  const top = high - 78;
  g.fillStyle = INK;
  g.fillRect(0, top - 6, wide, 90);
  g.fillStyle = TEAL;
  g.fillRect(0, top, wide, 84);
  flood(canvas, rise * 60 + float * 118, time);
  if (float > 0)
    duck(
      g,
      wide - 90 - float * 60,
      high + 4 - rise * 60 - float * 118 + (1 - ramp(float, 0, 0.6)) * 130,
    );
  lettering(g, "BRIGHTWATER PLUMBING", [wide / 2, top + 42], {
    size: 56,
    room: wide * 0.94,
    edge: DARK,
  });
  const at = [(wide + 300) / 2, 82] as const;
  const place = { at, room: wide - 330 };
  if (time < asks) words(canvas, ["WE ANSWER", "THE PHONE."], time - 1.2, place);
  else if (time < answers) words(canvas, ["AND FIX", "THE PIPES?"], time - asks - 0.2, place);
  else words(canvas, ["ONE THING", "AT A TIME."], time - answers, { ...place, color: "#ffe066" });
};
