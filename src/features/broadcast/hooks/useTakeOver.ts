import * as React from "react";

import type { EyesChoice } from "@feat/broadcast/renderer/eyes/roles";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { isSubstitution } from "@feat/gameplay/context/playEvents";

/** When the player somebody watches through is replaced, the view goes on with the new one. */
export const useTakeOver = (
  revealed: PlayEvent | null,
  eyes: EyesChoice | null,
  onChange: (eyes: EyesChoice) => void,
): void => {
  const latest = React.useRef({ eyes, onChange });
  latest.current = { eyes, onChange };
  React.useEffect(() => {
    const { eyes: now, onChange: change } = latest.current;
    if (!revealed || !isSubstitution(revealed) || now?.kind !== "player") return;
    if (now.team === revealed.team && now.id === revealed.outId)
      change({ ...now, id: revealed.inId });
  }, [revealed]);
};
