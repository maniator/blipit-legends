import * as React from "react";

import { getDeviceVoices, subscribeVoices } from "@feat/gameplay/broadcast/commentary/device";
import type { Role } from "@feat/gameplay/broadcast/commentary/types";
import { defaultStudio } from "@feat/gameplay/broadcast/commentary/voiceBank";
import { useLocalStorage } from "usehooks-ts";

export function useCommentaryStyle() {
  const [stored, setStyle] = useLocalStorage<unknown>("commentaryStyle", "tv");
  return [stored === "radio" ? "radio" : "tv", setStyle] as const;
}

export function useVoicePack() {
  const [stored, setRecorded] = useLocalStorage<unknown>("recordedCommentary", defaultStudio);
  return [stored === true, setRecorded] as const;
}

/** Store scalar preferences only. If an installed voice goes away, use the
 * automatic pairing until the browser reports that voice URI again. */
export function useAnnouncer(role: Role) {
  const voices = React.useSyncExternalStore(subscribeVoices, getDeviceVoices);
  const [stored, setVoice] = useLocalStorage<unknown>(`commentaryVoice:${role}`, "");
  const [gain, setLevel] = useLocalStorage<unknown>(`commentaryLevel:${role}`, 1);
  const level = typeof gain === "number" && gain >= 0 && gain <= 1 ? gain : 1;
  const voice =
    stored === "device" || voices.some((v) => v.voiceURI === stored) ? String(stored) : "";
  const channel = React.useMemo(() => ({ voice, level }), [voice, level]);
  return { channel, voices, setLevel, setVoice };
}
