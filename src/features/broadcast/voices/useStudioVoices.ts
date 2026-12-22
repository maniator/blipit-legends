import * as React from "react";

import type { PackState } from "@feat/broadcast/booth/voice/pack";
import type { VoiceChoice } from "@feat/broadcast/components/settings";
import { useBroadcastSettings } from "@feat/broadcast/components/settings";

import type { ConnectionKind } from "./connection";
import { canTellWifi, connectionKind, watchConnection } from "./connection";
import {
  checkStudioVoices,
  downloadStudioVoices,
  stopStudioVoices,
  studioVoicePack,
} from "./studioVoices";

export interface StudioVoices {
  state: PackState;
  /** What the player answered; nothing is ever downloaded while it is "ask" or "no". */
  choice: VoiceChoice;
  connection: ConnectionKind;
  /** The browser can tell Wi-Fi from mobile data, so waiting for it can be offered. */
  canWait: boolean;
  download: () => void;
  waitForWifi: () => void;
  /** "Not now", and also what stopping a download or a wait means. */
  decline: () => void;
  remove: () => void;
}

const subscribe = (listener: () => void) => studioVoicePack().subscribe(listener);
const packState = () => studioVoicePack().getState();

/** The player's answer about the studio voices, and the download that follows from it. */
export const useStudioVoices = (): StudioVoices => {
  const [{ studioVoices: choice }, update] = useBroadcastSettings();
  const state = React.useSyncExternalStore(subscribe, packState);
  const connection = React.useSyncExternalStore(watchConnection, connectionKind);
  const { status } = state;

  React.useEffect(() => void checkStudioVoices(), []);

  React.useEffect(() => {
    // An unfinished download carries on by itself only where it surely costs nothing.
    const wanted = choice === "wifi" || choice === "yes";
    if (wanted && connection === "wifi" && status === "available") void downloadStudioVoices();
    if (choice === "wifi" && connection === "metered") {
      if (status === "downloading") stopStudioVoices();
      if (status === "failed") void checkStudioVoices();
    }
  }, [choice, connection, status]);

  return {
    state,
    choice,
    connection,
    canWait: canTellWifi(),
    download: () => {
      update({ studioVoices: "yes" });
      // Asks the browser not to clear this site's storage when the device runs low.
      void navigator.storage?.persist?.().catch(() => false);
      void downloadStudioVoices();
    },
    waitForWifi: () => update({ studioVoices: "wifi" }),
    decline: () => {
      update({ studioVoices: "no" });
      stopStudioVoices();
    },
    remove: () => {
      update({ studioVoices: "no" });
      void studioVoicePack().remove();
    },
  };
};
