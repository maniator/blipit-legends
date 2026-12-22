import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { PlayScript } from "@feat/broadcast/timeline/types";

/** Balls that come to rest this high up are in the seats, the batter's eye or the screen. */
const OFF_THE_GROUND = 1;

/**
 * A hit ball in the air that nobody on the field will get, with the seconds of play it has left.
 * Says nothing before the audience may know that, or the fans would give a home run away.
 */
export const comingDown = (
  { ball, revealAt }: Pick<PlayScript, "ball" | "revealAt">,
  time: number,
): { at: Vec3; seconds: number } | null => {
  if (time < revealAt) return null;
  const i = ball.findIndex(({ t0, t1 }) => t0 <= time && time < t1);
  const now = ball[i];
  if (now?.kind !== "flight" || ball[i + 1]?.kind !== "dead") return null;
  return { at: now.to, seconds: now.t1 - time };
};

/** The ball has come down among people or behind something, so it should not hang in the air. */
export const outOfSight = ({ ball }: Pick<PlayScript, "ball">, time: number): boolean => {
  const last = ball.findLast(({ t0 }) => t0 <= time);
  return last?.kind === "dead" && last.at[1] > OFF_THE_GROUND;
};
