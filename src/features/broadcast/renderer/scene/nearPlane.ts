import { OWN_BODY } from "@feat/broadcast/renderer/seat/SeatView";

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
  seated,
  free,
  metres,
}: {
  seated: boolean;
  free: boolean;
  /** From the camera to what it films. */
  metres: number;
}): number => {
  if (seated) return OWN_BODY;
  return free ? NEAR : Math.min(PASSING, Math.max(NEAR, metres * CLEAR_AHEAD));
};
