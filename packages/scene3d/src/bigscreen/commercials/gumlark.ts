import { gumlark } from "../../renderer/ballpark/houseSigns";
import { pop, ramp, smooth } from "../ease";
import { fill, ink, oval, polygon, stroke } from "../paint";
import type { Commercial } from "./types";
import { words } from "./words";

const CREAM = "#f6ead7";
const logo = gumlark(CREAM);

/** A ballpark from above, in the studio's flat style. */
const ballpark = (g: CanvasRenderingContext2D, x: number, y: number, size: number): void => {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  const wedge = (reach: number) => (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(0, 18);
    c.arc(0, 0, reach, -Math.PI * 0.76, -Math.PI * 0.24);
    c.closePath();
  };
  // Stands all the way round, then grass, dirt and the diamond.
  ink(g, [{ trace: oval(0, -78, 178, 138), color: "#30486e" }], 6);
  stroke(g, "#6f88b0", 5, oval(0, -78, 160, 122));
  stroke(g, "#6f88b0", 5, oval(0, -78, 144, 107));
  ink(g, [{ trace: wedge(168), color: "#4fa85a" }], 4);
  fill(g, "#c98a55", wedge(84));
  fill(g, "#4fa85a", polygon([0, -8], [40, -42], [0, -76], [-40, -42]));
  for (const [bx, by] of [[0, 0], [46, -42], [0, -84], [-46, -42]] as const) {
    g.fillStyle = "#ffffff";
    g.fillRect(bx - 5, by - 5, 10, 10);
  } // prettier-ignore
  g.restore();
};

/** "They make games." "Baseball games?" "You're sitting in one, Jim." */
export const drawGumlark: Commercial = (canvas, time, { asks, answers, punch }) => {
  const { g, wide, high } = canvas;
  g.fillStyle = CREAM;
  g.fillRect(0, 0, wide, high);
  // The logo steps up out of the way when the ballpark comes in underneath.
  const aside = smooth(ramp(time, answers - 0.1, answers + 0.5));
  const share = 1 - aside * 0.5;
  g.save();
  g.translate(aside * 14, (1 - aside) * 70);
  g.scale(share, share);
  logo(g, wide, 200);
  g.restore();
  const shown = { at: [wide / 2, 330] as const, room: wide * 0.86, size: 84 };
  if (time < asks) return words(canvas, ["THEY MAKE GAMES."], time - 1.1, shown);
  if (time < answers) return words(canvas, ["BASEBALL GAMES?"], time - asks - 0.1, shown);
  const spot = [wide * 0.72, 322] as const;
  g.save();
  // Not before the logo is out of the way.
  g.globalAlpha = smooth(ramp(time, answers + 0.4, answers + 0.8));
  ballpark(g, spot[0], spot[1], 1.14);
  g.restore();
  words(canvas, ["YOU'RE", "IN ONE."], time - answers - 0.2, {
    at: [wide * 0.22, 262],
    room: wide * 0.4,
    size: 84,
    color: "#ffd23f",
  });
  // A pin drops on the seats beside first base, where the good seats are.
  const drop = ramp(time, punch - 0.2, punch + 0.25);
  if (drop <= 0) return;
  const [x, y] = [spot[0] + 137, spot[1] - 26 - (1 - pop(drop)) * 120];
  ink(g, [
    { trace: polygon([x - 17, y - 34], [x + 17, y - 34], [x, y]), color: "#e23d33" },
    { trace: oval(x, y - 44, 22), color: "#e23d33" },
  ], 4); // prettier-ignore
  fill(g, "#ffffff", oval(x, y - 44, 9));
};
