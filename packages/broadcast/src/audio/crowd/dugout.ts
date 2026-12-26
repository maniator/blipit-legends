import { dugoutSpot } from "@blipit/scene3d/field/geometry";
import type { BenchLine } from "@blipit/scene3d/timeline/types";

import type { ClipLibrary } from "../clips";
import { createRest } from "../rest";
import type { Sounding } from "../sounding";
import type { Stage } from "../stage";

export interface DugoutOptions {
  ctx: BaseAudioContext;
  clips: ClipLibrary;
  stage: Stage;
  sounding: Sounding;
}

/**
 * All lines are in one recording, in this order. The times match dugoutClip in
 * scripts/broadcast/audio/crowd.mjs, plus the half second of margin before it.
 */
const LINES: readonly BenchLine[] = ["eye", "go", "battle", "runner", "stay", "hands"];
const FIRST = 1.28;
const APART = 3.1;
const LONGEST = 2.95;
/** The recording is quieter than the players' shouts, and stays below them. */
const LEVEL = 0.35;
const [X, Z] = dugoutSpot(1);

/** The home bench, one line at a time. Returns whether it was said. */
export const createDugout = ({ ctx, clips, stage, sounding }: DugoutOptions) => {
  const rest = createRest<BenchLine>();
  return (line: BenchLine): boolean => {
    const buffer = clips.get("dugout");
    if (!buffer || !rest.take([line], ctx.currentTime)) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const { node, seconds } = stage.placeVoice([X, 1.4, Z]);
    sounding.start(source, {
      gain: LEVEL,
      destination: node,
      when: ctx.currentTime + seconds,
      part: { from: FIRST + LINES.indexOf(line) * APART, seconds: LONGEST },
    });
    return true;
  };
};
