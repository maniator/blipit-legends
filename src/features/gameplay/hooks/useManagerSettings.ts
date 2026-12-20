import * as React from "react";

import type { Strategy } from "@feat/gameplay/context/index";
import { getDefaultDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { useLocalStorage } from "usehooks-ts";

/** Saved preferences seed a game once. Another tab can update those defaults
 * but must never change who owns a decision or the next checkpoint here. */
function useGameSetting<T>(key: string, fallback: T) {
  const [initial, save] = useLocalStorage<T>(key, fallback);
  const [value, setValue] = React.useState(initial);
  const update = React.useCallback(
    (next: T) => {
      setValue(next);
      save(next);
    },
    [save],
  );
  return [value, update] as const;
}

export function useManagerSettings() {
  return {
    mode: useGameSetting("managerMode", false),
    team: useGameSetting<0 | 1>("managedTeam", 0),
    strategy: useGameSetting<Strategy>("strategy", "balanced"),
    decisions: useGameSetting("managerDecisionValues", getDefaultDecisionValues()),
  };
}
