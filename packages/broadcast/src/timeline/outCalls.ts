import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { ScriptDraft } from "./scriptDraft";

/** Seconds from the first out to the end of the play from which the outs are called one by one. */
const OUTS_APART = 1;
/** Seconds between two outs under which a call of the first would run into the second. */
const TOO_CLOSE = 1.2;
/** Seconds from the ball in the glove to the booth's cue. */
const SEEN = 0.05;

const ON_THE_GROUND = new Set<PitchEvent["contact"]>(["weak_grounder", "hard_grounder", "bunt"]);
const FORCES = new Set<PitchEvent["result"]>(["double_play", "fielders_choice"]);

/**
 * Has the booth call the outs of a ground ball as they are made, instead of all of them at the end.
 * The first gets its cue whether or not a second follows, so hearing it says nothing about that.
 * `outsAt` is when each runner was out, and `revealAt` has to be known. At high speed there is no
 * time for more than one call.
 */
export const cueOuts = (
  draft: ScriptDraft,
  event: PitchEvent,
  { outsAt, pacing }: { outsAt: readonly number[]; pacing: Pacing },
): void => {
  if (pacing === "fast" || !ON_THE_GROUND.has(event.contact) || !FORCES.has(event.result)) return;
  // With two down nobody goes for two, and three at once are told at the end.
  if (event.before.outs === 2 || event.outs > 2 || outsAt.length !== event.outs) return;
  const [first, second] = [...outsAt].sort((a, b) => a - b);
  if (draft.revealAt - first < OUTS_APART) return;
  // Then one call tells of both, as the second is made.
  if (second === undefined || second - first >= TOO_CLOSE)
    draft.cue({ t: first + SEEN, kind: "booth", beat: "first_out" });
  if (second !== undefined) draft.cue({ t: second + SEEN, kind: "booth", beat: "second_out" });
};
