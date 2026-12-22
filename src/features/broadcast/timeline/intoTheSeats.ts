import type { Vec3 } from "@feat/broadcast/field/geometry";
import { handsNear } from "@feat/broadcast/renderer/ballpark/stands";

/** Ends a ball in the hands of whoever sits where it was going, or leaves it where no seats are. */
export const intoTheSeats = (to: Vec3): Vec3 => handsNear(to[0], to[2]) ?? to;
