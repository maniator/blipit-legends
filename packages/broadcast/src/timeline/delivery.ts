import { getMotionInfo } from "@blipit/scene3d/motion";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";

export interface Delivery {
  /** The pitcher comes set. */
  set: number;
  release: number;
}

/** When the pitcher throws in this play. Never depends on what becomes of the pitch. */
export const deliveryOf = ({ segments }: Pick<ActorTrack, "segments">): Delivery | null => {
  const thrown = segments.find(({ motion }) => /^pitch_(windup|stretch)$/.test(motion));
  if (!thrown) return null;
  const { markers } = getMotionInfo(thrown.motion, thrown.params);
  const set = segments.find(({ motion }) => motion === "pitch_set")?.t0 ?? thrown.t0;
  return { set, release: thrown.t0 - thrown.offset + (markers.release ?? 1.2) };
};
