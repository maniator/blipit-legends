import type { PlayScript as Script } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

/** A script that still knows everything about the play it was made from. */
export type PlayScript = Script<PlayEvent>;

/** The script to draw at `time`, and the time in it: a script in acts shows one after another. */
export const actAt = (script: PlayScript, time: number): { script: PlayScript; time: number } => {
  const act = script.acts?.filter(({ from }) => from <= time).pop();
  return act ? { script: act.script, time: time - act.from } : { script, time };
};
