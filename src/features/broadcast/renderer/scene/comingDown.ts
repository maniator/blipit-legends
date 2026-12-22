import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { PlayScript } from "@feat/broadcast/timeline/types";

/** A hit ball in the air that nobody on the field will get, with the seconds it has left. */
export const comingDown = (
  { ball }: Pick<PlayScript, "ball">,
  time: number,
): { at: Vec3; seconds: number } | null => {
  const i = ball.findIndex(({ t0, t1 }) => t0 <= time && time < t1);
  const now = ball[i];
  if (now?.kind !== "flight" || ball[i + 1]?.kind !== "dead") return null;
  return { at: now.to, seconds: now.t1 - time };
};
