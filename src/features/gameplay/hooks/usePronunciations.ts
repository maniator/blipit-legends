import * as React from "react";

import {
  parsePronunciations,
  updatePronunciation,
} from "@feat/gameplay/broadcast/commentary/pronunciation";
import { useLocalStorage } from "usehooks-ts";

export function usePronunciations() {
  const [stored, setStored] = useLocalStorage<unknown>("commentaryPronunciations", "");
  const pronunciations = React.useMemo(() => parsePronunciations(stored), [stored]);
  const change = (name: string, reading: string) =>
    setStored((current: unknown) => updatePronunciation(current, [name, reading]));
  return { pronunciations, change };
}
