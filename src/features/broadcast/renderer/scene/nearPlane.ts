import { EYES_NEAR } from "@feat/broadcast/renderer/eyes/EyesView";
import { SEAT_NEAR } from "@feat/broadcast/renderer/seat/SeatView";

/** Metres from a camera at which the picture begins. */
export const NEAR = 0.3;
/** Share of the way to whatever a television camera films that has nothing in it. */
const CLEAR_AHEAD = 0.05;
/** Players leaving the field pass a camera beside it this close, whatever it films. */
const PASSING = 2.5;

/**
 * Where the picture begins. Television cameras stand far away and nothing is right in front of them, a passing player aside.
 * Said to the graphics card, that tells hair from the helmet a few millimetres above it.
 */
export const nearPlaneOf = ({
  inside = false,
  seated,
  free,
  metres,
}: {
  /** Seen through the eyes of somebody on the field, with their own cap and hands close by. */
  inside?: boolean;
  seated: boolean;
  free: boolean;
  /** From the camera to what it films. */
  metres: number;
}): number => {
  if (inside) return EYES_NEAR;
  if (seated) return SEAT_NEAR;
  return free ? NEAR : Math.min(PASSING, Math.max(NEAR, metres * CLEAR_AHEAD));
};
