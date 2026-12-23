import { pop, ramp, smooth } from "../ease";
import { blob, fill, INK, ink, lettering, oval, polygon } from "../paint";
import type { Canvas, Commercial } from "./types";

const RED = "#a12a33";
const FLIGHTS = ["7:05", "12:30", "6:15"] as const;
/** Seconds between one row's answer and the next. */
const STEP = 0.28;

const sky = ({ g, wide, high }: Canvas, time: number): void => {
  const blue = g.createLinearGradient(0, 0, 0, high);
  blue.addColorStop(0, "#4aa3dc");
  blue.addColorStop(1, "#cfeaf7");
  g.fillStyle = blue;
  g.fillRect(0, 0, wide, high);
  for (const [x, y, size] of [[90, 60, 1], [420, 34, 0.7], [690, 78, 1.1]] as const) {
    const at = x - time * 4;
    for (const [dx, dy, r] of [[-34, 6, 20], [0, -4, 30], [34, 6, 22]] as const)
      fill(g, "#ffffff", oval(at + dx * size, y + dy * size, r * 1.3 * size, r * size));
  } // prettier-ignore
};

const plane = (g: CanvasRenderingContext2D, x: number, y: number): void => {
  g.save();
  g.translate(x, y);
  ink(g, [
    { trace: polygon([-96, -10], [-122, -56], [-94, -56], [-62, -14]), color: RED },
    { trace: blob([-110, -8], [-40, -26], [70, -26], [118, 0], [70, 20], [-60, 18]), color: "#ffffff" }, // prettier-ignore
    { trace: polygon([-20, 4], [-62, 44], [-36, 44], [32, 6]), color: RED },
  ]);
  for (let i = -3; i < 4; i++) fill(g, "#4a6f96", oval(i * 18, -8, 5));
  fill(g, "#4a6f96", polygon([78, -16], [98, -8], [78, -6]));
  g.restore();
};

/** A row's destination: a flap that turns over from a blank to the answer. */
const flap = (
  g: CanvasRenderingContext2D,
  [x, y, w]: readonly [number, number, number],
  turn: number,
): void => {
  const open = Math.abs(Math.cos(turn * Math.PI));
  const told = turn > 0.5;
  g.save();
  g.translate(x + w / 2, y);
  g.scale(1, Math.max(0.05, open));
  g.fillStyle = told ? "#ffe066" : "#2c333d";
  g.fillRect(-w / 2, -27, w, 54);
  if (told) {
    g.font = "900 44px 'Liberation Sans', Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#1a1f27";
    g.fillText("DIDN'T SAY", 0, 2, w - 20);
  }
  g.restore();
};

/** "Three flights a day." "Where to?" "They didn't say." */
export const drawKestrel: Commercial = (canvas, time, { asks, answers }) => {
  const { g, wide, high } = canvas;
  sky(canvas, time);
  const pass = ramp(time, 0, 7.5);
  plane(g, -140 + pass * (wide + 300), 78 - Math.sin(pass * Math.PI) * 14);
  const left = 40;
  const top = 122;
  g.fillStyle = INK;
  g.fillRect(left - 6, top - 6, wide - 68, 232);
  g.fillStyle = "#171b21";
  g.fillRect(left, top, wide - 80, 220);
  const font = (size: number) => `900 ${size}px 'Liberation Sans', Arial, Helvetica, sans-serif`;
  const column = left + 330;
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = font(26);
  g.fillStyle = "#9fb0c2";
  g.fillText("DEPARTS", left + 26, top + 24);
  // The question is about this column: once asked, its heading becomes the question.
  const asked = smooth(ramp(time, asks, asks + 0.3));
  if (asked < 1) g.fillText("TO", column, top + 24);
  FLIGHTS.forEach((at, i) => {
    const y = top + 72 + i * 58;
    const shown = smooth(ramp(time, 0.5 + i * 0.6, 0.9 + i * 0.6));
    g.globalAlpha = shown;
    g.font = font(50);
    g.fillStyle = "#ffffff";
    g.fillText(at, left + 26, y + 2);
    g.globalAlpha = 1;
    const turn = smooth(ramp(time, answers + 0.15 + i * STEP, answers + 0.6 + i * STEP));
    flap(g, [column, y, wide - 80 - 356], turn);
  });
  // Large enough for the upper deck, over flaps that are still blank.
  if (asked > 0 && time < answers + 0.2)
    lettering(g, "WHERE TO?", [column + (wide - 80 - 356) / 2, top + 130], {
      size: 92,
      room: wide - 80 - 340,
      color: "#ffe066",
      scale: pop(asked),
    });
  g.fillStyle = INK;
  g.fillRect(0, high - 78, wide, 78);
  g.fillStyle = RED;
  g.fillRect(0, high - 72, wide, 72);
  lettering(g, "KESTREL AIR", [wide * 0.29, high - 34], { size: 58, room: wide * 0.5, edge: "#5f1219" }); // prettier-ignore
  lettering(g, "THREE FLIGHTS A DAY", [wide * 0.77, high - 33], { size: 36, room: wide * 0.39, edge: "#5f1219", color: "#ffe9b8" }); // prettier-ignore
};
