import type { Pose } from "./anatomy";
import { drawBulldog } from "./bulldog";
import { drawGoose } from "./goose";
import { drawRabbit } from "./rabbit";
import { drawTurtle } from "./turtle";

export type { Pose } from "./anatomy";

export interface Runner {
  name: string;
  /** The color a fan in the far seats knows it by. */
  color: string;
  /** Lengths covered in one stride. */
  stride: number;
  /** From the ground to the top of its head, in its own units. */
  tall: number;
  /** How high it bounds. */
  hop: number;
  /** Colors behind it on the winner card, chosen to set it off. */
  rays: readonly [string, string];
  draw: (g: CanvasRenderingContext2D, pose: Pose) => void;
}

const GOLD = ["#f59f00", "#ffd43b"] as const;
const VIOLET = ["#5b21b6", "#7c3aed"] as const;

/** The field. A runner's number in a race is its place in this list. */
export const FIELD: readonly Runner[] = [
  {
    name: "SIR DROOL",
    color: "#5b95ff",
    stride: 1.5,
    tall: 134,
    hop: 9,
    rays: GOLD,
    draw: drawBulldog,
  },
  {
    name: "LADY HONK",
    color: "#ffffff",
    stride: 1.35,
    tall: 156,
    hop: 6,
    rays: GOLD,
    draw: drawGoose,
  },
  {
    name: "ZIPPY SHELL",
    color: "#4ade5f",
    stride: 1.15,
    tall: 124,
    hop: 5,
    rays: VIOLET,
    draw: drawTurtle,
  },
  {
    name: "BUN VOYAGE",
    color: "#ff7ab5",
    stride: 1.75,
    tall: 150,
    hop: 20,
    rays: GOLD,
    draw: drawRabbit,
  },
];

/** Draws a runner with its nose at x and its shadow on the ground at y. */
export const drawRunner = (
  g: CanvasRenderingContext2D,
  runner: Runner,
  { x, y, size, ...pose }: Pose & { x: number; y: number; size: number },
): void => {
  const beat = pose.phase * Math.PI * 2;
  const air = Math.max(0, Math.sin(beat + 0.6)) * pose.effort;
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.fillStyle = "rgba(40, 16, 20, 0.35)";
  g.beginPath();
  g.ellipse(-86, 2, 78 - air * 14, 11 - air * 2, 0, 0, Math.PI * 2);
  g.fill();
  g.translate(-80, -air * runner.hop);
  g.rotate(Math.sin(beat) * 0.05 * pose.effort);
  g.scale(1 + 0.05 * air, 1 - 0.04 * air);
  g.translate(80, 0);
  runner.draw(g, pose);
  g.restore();
};
