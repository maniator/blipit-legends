import type { Art } from "../art";
import { bothSides, circle, line, outlined } from "../art";

export const STITCH_RED = "#d2232f";

export const baseball: Art = [
  outlined(circle(0, 0, 17), "#fff8ec"),
  bothSides(line("M11.6 -12.4C5 -6 5 6 11.6 12.4", 2.8, STITCH_RED)),
];
