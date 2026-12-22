import * as React from "react";

import { useLocalStorage } from "usehooks-ts";

export interface CrowdVolume {
  /** 0–1. */
  volume: number;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggle: () => void;
}

/** What turning the crowd on for the first time gives. */
const FIRST_VOLUME = 0.6;

/** Crowd sound in the Classic view. Off until somebody turns it on, since it has to be downloaded. */
export const useCrowdVolume = (): CrowdVolume => {
  const [stored, setStored] = useLocalStorage("crowdVolume", 0);
  const volume = typeof stored === "number" && stored >= 0 && stored <= 1 ? stored : 0;
  const before = React.useRef(FIRST_VOLUME);
  if (volume > 0) before.current = volume;

  return {
    volume,
    onChange: (e) => {
      const next = parseFloat(e.target.value);
      if (Number.isFinite(next)) setStored(Math.max(0, Math.min(1, next)));
    },
    onToggle: () => setStored(volume > 0 ? 0 : before.current),
  };
};
