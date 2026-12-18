import * as React from "react";

import type { BroadcastVolumes } from "@feat/gameplay/broadcast/audio";
import {
  boothKiB,
  getBoothStatus,
  subscribeBooth,
} from "@feat/gameplay/broadcast/commentary/voiceBank";
import { useCommentaryStyle, useVoicePack } from "@feat/gameplay/hooks/useCommentaryStyle";
import { useLocalStorage } from "usehooks-ts";

import { broadcastVolume } from "./preferences";
import { SoundControls, SoundLevel, SoundPanel, ViewSelect } from "./styles";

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
  const [style, setStyle] = useCommentaryStyle();
  const [recorded, setRecorded] = useVoicePack();
  const status = React.useSyncExternalStore(subscribeBooth, getBoothStatus);
  const notice = {
    off: "Starts with commentary at Normal or Slow.",
    loading: "Loading voices… Select Device to cancel.",
    ready: "Studio calls ready. Device reads names and scores.",
    gesture: "Tap to enable studio voices.",
    unavailable: "Studio voices unavailable. Using device speech.",
  }[status];
  return (
    <SoundControls>
      <summary>Stadium audio</summary>
      <SoundPanel>
        <SoundLevel>
          Commentary
          <ViewSelect
            data-testid="commentary-style"
            aria-label="Commentary style"
            value={style}
            onChange={(event) => setStyle(event.target.value)}
          >
            <option value="tv">TV</option>
            <option value="radio">Radio</option>
          </ViewSelect>
        </SoundLevel>
        {style === "tv" && (
          <>
            <SoundLevel>
              Voices
              <ViewSelect
                aria-label="TV voices"
                value={recorded ? "studio" : "device"}
                onChange={(event) => setRecorded(event.target.value === "studio")}
              >
                <option value="device">Device</option>
                <option value="studio">Studio + device ({boothKiB} KiB)</option>
              </ViewSelect>
            </SoundLevel>
            {recorded && <small role="status">{notice}</small>}
          </>
        )}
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
