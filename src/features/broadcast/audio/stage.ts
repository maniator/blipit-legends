import type { Vec3 } from "@feat/broadcast/field/geometry";

/** Where sounds come from: around the camera in 3D, straight ahead in Classic. */
export interface Stage {
  setListener(pose: { position: Vec3; forward: Vec3 } | null): void;
  /** Node to play a field sound into. */
  place(at: Vec3 | null): AudioNode;
  /** −1 left … 1 right for a direction from home plate, as the camera sees it. */
  panToward(x: number): number;
}

/**
 * Field microphones carry the action to the viewer, so level falls gently with distance: a
 * center-field camera 125 m away still hears the bat, only a little smaller.
 */
const REFERENCE = 30;
const ROLLOFF = 0.35;
/** Camera movement below this is inaudible and not worth updating. */
const STILL = 0.05;

export const createStage = (ctx: BaseAudioContext, output: AudioNode): Stage => {
  let pose: { position: Vec3; forward: Vec3 } | null = null;

  const moved = (next: { position: Vec3; forward: Vec3 }): boolean =>
    !pose ||
    next.position.some((v, i) => Math.abs(v - pose!.position[i]) > STILL) ||
    next.forward.some((v, i) => Math.abs(v - pose!.forward[i]) > STILL / 5);

  const apply = ({ position, forward }: { position: Vec3; forward: Vec3 }): void => {
    const { listener } = ctx;
    if (listener.positionX) {
      listener.positionX.value = position[0];
      listener.positionY.value = position[1];
      listener.positionZ.value = position[2];
      listener.forwardX.value = forward[0];
      listener.forwardY.value = forward[1];
      listener.forwardZ.value = forward[2];
      return;
    }
    // Firefox still exposes only the older methods.
    listener.setPosition(...position);
    listener.setOrientation(...forward, 0, 1, 0);
  };

  return {
    setListener: (next) => {
      if (next && moved(next)) apply(next);
      if (!next || moved(next)) pose = next;
    },
    place: (at) => {
      if (!pose || !at) return output;
      const panner = ctx.createPanner();
      panner.panningModel = "equalpower";
      panner.distanceModel = "inverse";
      panner.refDistance = REFERENCE;
      panner.rolloffFactor = ROLLOFF;
      panner.positionX.value = at[0];
      panner.positionY.value = at[1];
      panner.positionZ.value = at[2];
      panner.connect(output);
      return panner;
    },
    // Facing −z (from the plate) first base is on the right; from center field it is on the left.
    panToward: (x) => (pose ? Math.max(-1, Math.min(1, -x * pose.forward[2])) : 0),
  };
};
