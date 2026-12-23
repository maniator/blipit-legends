import type { BattedDirection } from "@blipit/scene3d/timeline/types";

/** The part of the field at this angle, in radians: 0 = center field, positive toward right. */
export const directionOf = (angle: number): BattedDirection["toward"] => {
  const deg = (angle * 180) / Math.PI;
  if (deg < -27) return "left";
  if (deg < -10) return "left_center";
  if (deg <= 10) return "center";
  return deg <= 27 ? "right_center" : "right";
};
