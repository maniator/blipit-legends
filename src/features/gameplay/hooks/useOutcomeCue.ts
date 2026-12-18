import * as React from "react";

import { broadcastEventKey } from "@feat/gameplay/broadcast/model/eventKey";
import type { BroadcastPacing } from "@feat/gameplay/broadcast/model/pacing";
import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";
import { useSimulationEvent } from "@feat/gameplay/context/index";

/** Keep at most one cue attached to this event. The renderer acknowledges
 * the frame even for immediate or reduced-motion presentations. */
export function useOutcomeCue(pacing?: BroadcastPacing) {
  const event = useSimulationEvent();
  const unsubscribe = React.useRef<(() => void) | undefined>(undefined);
  const cancel = React.useCallback(() => {
    unsubscribe.current?.();
    unsubscribe.current = undefined;
  }, []);

  React.useLayoutEffect(() => cancel, [cancel, event, pacing]);
  const cue = React.useCallback(
    (play: () => void) => {
      if (!pacing?.waitForOutcome) return play();
      if (!event || broadcastHidden()) return;
      const { after, sequence } = event;
      cancel();
      const key = broadcastEventKey(after.gameInstanceId, after.teams, sequence);
      unsubscribe.current = pacing.waitForOutcome(key, (skipped) => {
        if (!skipped && !broadcastHidden()) play();
      });
    },
    [cancel, event, pacing],
  );

  return { event, cue, cancel };
}
