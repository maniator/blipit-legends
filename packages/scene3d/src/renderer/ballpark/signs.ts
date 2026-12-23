import { CanvasTexture, SRGBColorSpace } from "three";

import type { ParkDesign } from "./design";
import { drawHouseSign, HOUSE_SIGNS, type HouseSign } from "./houseSigns";
import { pick } from "./variety";

/** Original, fictional sponsors for the wall and backstop boards. */
interface Sponsor {
  name: string;
  line: string;
  ink: string;
  paper: string;
  font: string;
  /** Easy on the eye behind a pitch: neither pale nor full of white letters. */
  calm?: boolean;
}

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "Inter, 'Helvetica Neue', Arial, sans-serif";

const SPONSORS: readonly Sponsor[] = [
  { name: "Pinwheel Coffee", line: "ROASTED DOWN THE STREET", ink: "#f4ead6", paper: "#3b2417", font: SERIF, calm: true },
  { name: "TALLOW & REED", line: "HARDWARE SINCE 1911", ink: "#1c2a44", paper: "#e9dfc6", font: SERIF },
  { name: "Bluebarrow", line: "HONEST ROOT BEER", ink: "#ffffff", paper: "#1d5a8f", font: SANS },
  { name: "OXBOW TIRE", line: "ROLL HOME SAFE", ink: "#f8d038", paper: "#1a1a1c", font: SANS, calm: true },
  { name: "Marigold Dairy", line: "ICE CREAM BY THE SCOOP", ink: "#8a2f1c", paper: "#f6d77a", font: SERIF },
  { name: "KESTREL AIR", line: "THREE FLIGHTS A DAY", ink: "#ffffff", paper: "#a12a33", font: SANS },
  { name: "Lumen County Credit Union", line: "NEIGHBORS FIRST", ink: "#ffffff", paper: "#1f6b4a", font: SANS },
  { name: "Whistlestop Hot Dogs", line: "MUSTARD ENCOURAGED", ink: "#fff3cf", paper: "#b5391f", font: SERIF, calm: true },
  { name: "HALF MOON LUMBER", line: "MEASURE TWICE", ink: "#f3efe4", paper: "#294334", font: SANS },
  { name: "Goldfinch Insurance", line: "JUST IN CASE", ink: "#20325a", paper: "#ffffff", font: SERIF },
  { name: "Quarry Street Books", line: "OPEN LATE", ink: "#f0e6d0", paper: "#45325e", font: SERIF, calm: true },
  { name: "BRIGHTWATER PLUMBING", line: "WE ANSWER THE PHONE", ink: "#ffffff", paper: "#20798b", font: SANS },
]; // prettier-ignore

export const SIGN_COLUMNS = 2;
export const SIGN_ROWS = 10;
const CELLS = SIGN_COLUMNS * SIGN_ROWS;

export interface SignSheet {
  texture: CanvasTexture;
  /** Texture rectangle [u0, v0, u1, v1] for the nth board. */
  rect(index: number): readonly [number, number, number, number];
  /** How many made-up sponsors there are. They come first. */
  count: number;
  /** The sponsors that can hang where the pitching camera looks, in this park's order. */
  calm: readonly number[];
  /** The board with one of the studio's own signs. */
  house(sign: HouseSign): number;
}

export const createSignSheet = (design: ParkDesign, large: boolean): SignSheet => {
  const canvas = document.createElement("canvas");
  canvas.width = large ? 2048 : 1024;
  canvas.height = canvas.width;
  const g = canvas.getContext("2d");
  const w = canvas.width / SIGN_COLUMNS;
  const h = canvas.height / SIGN_ROWS;
  const order = SPONSORS.map((s, i) => ({ s, k: pick(design.seed, i, 40) })).sort(
    (a, b) => a.k - b.k,
  );
  if (g) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    const corner = (i: number) =>
      [(i % SIGN_COLUMNS) * w, Math.floor(i / SIGN_COLUMNS) * h] as const;
    order.forEach(({ s }, i) => board(g, s, ...corner(i), w, h));
    HOUSE_SIGNS.forEach((sign, i) =>
      drawHouseSign(g, sign, [...corner(SPONSORS.length + i), w, h]),
    );
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return {
    texture,
    count: SPONSORS.length,
    calm: order.flatMap(({ s }, i) => (s.calm ? [i] : [])),
    house: (sign) => SPONSORS.length + HOUSE_SIGNS.indexOf(sign),
    rect: (index) => {
      const i = index % CELLS;
      const u = (i % SIGN_COLUMNS) / SIGN_COLUMNS;
      const v = 1 - Math.floor(i / SIGN_COLUMNS) / SIGN_ROWS;
      const e = 0.002;
      return [u + e, v - 1 / SIGN_ROWS + e, u + 1 / SIGN_COLUMNS - e, v - e];
    },
  };
};

const board = (
  g: CanvasRenderingContext2D,
  s: Sponsor,
  x: number,
  y: number,
  w: number,
  h: number,
): void => {
  g.fillStyle = s.paper;
  g.fillRect(x, y, w, h);
  g.strokeStyle = s.ink;
  g.globalAlpha = 0.55;
  g.lineWidth = h * 0.018;
  g.strokeRect(x + h * 0.07, y + h * 0.07, w - h * 0.14, h * 0.86);
  g.globalAlpha = 1;
  g.fillStyle = s.ink;
  let size = h * 0.44;
  g.font = `700 ${size}px ${s.font}`;
  const wide = g.measureText(s.name).width;
  if (wide > w * 0.86) size *= (w * 0.86) / wide;
  g.font = `700 ${size}px ${s.font}`;
  g.fillText(s.name, x + w / 2, y + h * 0.43);
  g.font = `600 ${h * 0.13}px ${SANS}`;
  g.fillText(s.line.split("").join("\u200a"), x + w / 2, y + h * 0.77);
};
