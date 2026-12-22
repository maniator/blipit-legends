import type { Art } from "../art";
import { place } from "../art";
import { baseball } from "../drawings/baseball";

export const juggledBalls = (): Art => [
  place({ x: -26, y: -6, scale: 0.62 }, baseball),
  place({ x: 0, y: -24, scale: 0.62 }, baseball),
  place({ x: 26, y: -6, scale: 0.62 }, baseball),
];
