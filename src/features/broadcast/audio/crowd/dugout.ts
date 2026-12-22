import type { GroundPoint } from "@blipit/scene3d/field/geometry";

import type { ClipLibrary } from "../clips";

/** Bench chatter, heard only when the 3D camera is close enough to eavesdrop. */
export interface Dugout {
  setPresent(present: boolean): void;
  setAudible(audible: boolean): void;
  refresh(): void;
}

/** Matches dugoutClip in scripts/broadcast/audio/crowd.mjs. */
const LOOP = { start: 0.5, end: 19.5 };

export const createDugout = (
  ctx: BaseAudioContext,
  clips: ClipLibrary,
  output: AudioNode,
  [x, z]: GroundPoint,
): Dugout => {
  let present = false;
  let audible = true;
  let stop: (() => void) | null = null;

  const update = (): void => {
    const buffer = clips.get("dugout");
    if (!present || !audible) {
      stop?.();
      stop = null;
      return;
    }
    if (stop || !buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = LOOP.start;
    source.loopEnd = LOOP.end;
    const panner = ctx.createPanner();
    panner.panningModel = "equalpower";
    panner.refDistance = 8;
    panner.rolloffFactor = 1.4;
    panner.positionX.value = x;
    panner.positionY.value = 1.2;
    panner.positionZ.value = z;
    const level = ctx.createGain();
    level.gain.value = 0.35;
    source.connect(level).connect(panner).connect(output);
    source.start(ctx.currentTime, LOOP.start);
    stop = () => {
      source.stop();
      panner.disconnect();
    };
  };

  return {
    setPresent: (next) => {
      if (next === present) return;
      present = next;
      update();
    },
    setAudible: (next) => {
      audible = next;
      update();
    },
    refresh: update,
  };
};
