import { clamp, pop } from "../ease";
import { lettering } from "../paint";
import type { Canvas } from "./types";

interface Place {
  /** The middle of the lines, across and down. */
  at: readonly [number, number];
  room: number;
  size?: number;
  color?: string;
}

/** The words of a commercial, a line each. They pop in once and then stand still. */
export const words = (
  { g }: Canvas,
  lines: readonly string[],
  since: number,
  { at: [x, y], room, size = 72, color = "#ffffff" }: Place,
): void =>
  lines.forEach((line, i) =>
    lettering(g, line, [x, y + (i - (lines.length - 1) / 2) * size], {
      size,
      room,
      color,
      scale: pop(clamp(0.3 + since * 3)),
    }),
  );
