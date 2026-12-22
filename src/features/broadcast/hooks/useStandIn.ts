import * as React from "react";

import type { EyesChoice } from "@blipit/scene3d/renderer/eyes/roles";
import { eyesFor, isPlaying } from "@feat/broadcast/components/eyesOptions";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { isSubstitution } from "@feat/gameplay/context/playEvents";

/** Who came in for whom in the game on screen. Outlives a look at the Classic view. */
const changes = { game: "", inFor: new Map<string, string>() };

const remember = (state: State, events: readonly PlayEvent[]): void => {
  const game = state.gameInstanceId ?? "";
  if (game !== changes.game) Object.assign(changes, { game, inFor: new Map() });
  for (const event of events)
    if (isSubstitution(event) && (event.before.gameInstanceId ?? "") === game)
      changes.inFor.set(`${event.team}:${event.outId}`, event.inId);
};

/**
 * Whose eyes to use now. When the player somebody watches through has been replaced, the view goes
 * on with whoever came in, for this game only: the viewer's own choice stays as it was. `state` is
 * the game as the viewer has seen it, so nothing is known before it is shown.
 */
export const useStandIn = (
  state: State,
  events: readonly PlayEvent[],
  choice: EyesChoice | null,
): EyesChoice => {
  React.useMemo(() => remember(state, events), [state, events]);
  if (choice?.kind !== "player") return eyesFor(state, choice);
  let { id } = choice;
  // Nobody comes back in, but a save may be loaded again, so no more steps than there are changes.
  for (let steps = 0; steps <= changes.inFor.size; steps++) {
    const now: EyesChoice = { ...choice, id };
    if (isPlaying(state, now)) return now;
    id = changes.inFor.get(`${choice.team}:${id}`) ?? id;
  }
  return eyesFor(state, choice);
};
