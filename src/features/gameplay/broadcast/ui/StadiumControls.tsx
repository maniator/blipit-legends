import * as React from "react";

import type { BroadcastVolumes } from "@feat/gameplay/broadcast/audio";
import { useLocalStorage } from "usehooks-ts";

import { BoothControls } from "./BoothControls";
import { broadcastVolume } from "./preferences";
import { PronunciationControls } from "./PronunciationControls";
import { SoundControls, SoundLevel, SoundPanel } from "./styles";

export function useStadiumLevels() {
  const [legacyCrowd] = useLocalStorage<unknown>("broadcastAmbience", false);
  const [crowd, setCrowd] = useLocalStorage<unknown>("broadcastCrowdLevel", legacyCrowd);
  const [ambience, setAmbience] = useLocalStorage<unknown>("broadcastStadiumLevel", 0);
  const [effects, setEffects] = useLocalStorage<unknown>("broadcastEffects", false);
  const volumes: BroadcastVolumes = React.useMemo(
    () => ({
      crowd: broadcastVolume(crowd),
      ambience: broadcastVolume(ambience),
      effects: broadcastVolume(effects),
    }),
    [crowd, ambience, effects],
  );
  return { volumes, setCrowd, setAmbience, setEffects };
}

export function StadiumControls({
  volumes,
  setCrowd,
  setAmbience,
  setEffects,
}: ReturnType<typeof useStadiumLevels>) {
  const stopPreview = React.useRef<(() => void) | undefined>(undefined);
  React.useEffect(() => () => stopPreview.current?.(), []);
  return (
    <SoundControls
      onToggle={(event) => {
        if (!event.currentTarget.open) stopPreview.current?.();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary>Stadium audio</summary>
      <SoundPanel>
        <BoothControls stopPreview={stopPreview} />
        <PronunciationControls stopPreview={stopPreview} />
        <SoundLevel>
          Crowd
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volumes.crowd}
            aria-label="Crowd volume"
            onChange={(event) => setCrowd(Number(event.target.value))}
          />
        </SoundLevel>
        <SoundLevel>
          Ambience
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volumes.ambience}
            aria-label="Stadium ambience volume"
            onChange={(event) => setAmbience(Number(event.target.value))}
          />
        </SoundLevel>
        <SoundLevel>
          Effects
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volumes.effects}
            aria-label="Sound effects volume"
            onChange={(event) => setEffects(Number(event.target.value))}
          />
        </SoundLevel>
      </SoundPanel>
    </SoundControls>
  );
}
