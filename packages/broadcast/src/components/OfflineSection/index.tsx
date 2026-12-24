import * as React from "react";

import {
  checkOffline,
  offlineState,
  saveOffline,
  watchOffline,
} from "@feat/broadcast/offline/offlineCopy";

import { QuietButton } from "../shared.styles";
import { Note, Progress } from "../VoicePackSection/styles";

const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

const download = () => void saveOffline();

/** Whether 3D works without a connection on this device, and the way to make sure it does. */
const OfflineSection: React.FunctionComponent = () => {
  const state = React.useSyncExternalStore(watchOffline, offlineState);
  React.useEffect(() => void checkOffline(), []);
  if (state.status === "unknown") return null;
  return (
    <div data-testid="broadcast-offline">
      {state.status === "available" && (
        <QuietButton type="button" onClick={download}>
          Download 3D for offline ({megabytes(state.bytes)})
        </QuietButton>
      )}
      {state.status === "saving" && (
        <>
          <Progress aria-label="3D download" max={state.bytes} value={state.loaded} />
          <Note>Saving 3D for offline</Note>
        </>
      )}
      {state.status === "saved" && <Note>3D is saved on this device and works offline.</Note>}
      {state.status === "failed" && (
        <>
          <Note role="alert">
            {state.noSpace
              ? "There isn\u2019t enough free space on this device to save 3D. You can still watch online."
              : "3D could not be saved. Check your connection."}
          </Note>
          <QuietButton type="button" onClick={download}>
            Try again
          </QuietButton>
        </>
      )}
    </div>
  );
};

export default OfflineSection;
