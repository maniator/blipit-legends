import * as React from "react";

import type { PackState, VoicePack } from "@feat/broadcast/booth";
import type { VoiceEngineKind } from "@feat/broadcast/booth/types";

import type { VoiceControls } from "../props";
import { QuietButton } from "../shared.styles";
import { Note, Progress, Status } from "./styles";

const KIND_LABELS: Record<VoiceEngineKind, string> = {
  neural: "Studio voices",
  device: "This device's voice",
  silent: "No voice available",
};

const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

const NO_PACK: PackState = { status: "unavailable" };
const noSubscription = () => () => {};
const noPack = () => NO_PACK;

const usePackState = (pack: VoicePack | null): PackState =>
  React.useSyncExternalStore(pack?.subscribe ?? noSubscription, pack?.getState ?? noPack);

/** Which voice the booth is using and why, and the optional studio voice download. */
const VoicePackSection: React.FunctionComponent<{ voice: VoiceControls }> = ({ voice }) => {
  const { kind, reason, pack } = voice;
  const state = usePackState(pack);
  const abort = React.useRef<AbortController | null>(null);
  const download = () => {
    abort.current = new AbortController();
    void pack?.download(abort.current.signal);
  };

  return (
    <div data-testid="broadcast-voices">
      <Status>
        <span>Voice in use</span>
        <strong>{KIND_LABELS[kind]}</strong>
      </Status>
      {reason && <Note>{reason}</Note>}
      {state.status === "unavailable" && (
        <Note>Studio voices can&rsquo;t be downloaded in this browser or on this site.</Note>
      )}
      {state.status === "available" && (
        <>
          <Note>More natural commentators. Kept on this device, and works offline afterwards.</Note>
          <QuietButton type="button" onClick={download}>
            Download studio voices ({megabytes(state.bytes)})
          </QuietButton>
        </>
      )}
      {state.status === "downloading" && (
        <>
          <Progress
            aria-label="Studio voices download"
            max={state.bytes || 1}
            value={state.loaded}
          />
          <Note>
            {megabytes(state.loaded)} of {megabytes(state.bytes)}
          </Note>
          <QuietButton type="button" onClick={() => abort.current?.abort()}>
            Cancel download
          </QuietButton>
        </>
      )}
      {state.status === "ready" && (
        <QuietButton type="button" onClick={() => void pack?.remove()}>
          Remove studio voices ({megabytes(state.bytes)})
        </QuietButton>
      )}
      {state.status === "failed" && (
        <>
          <Note role="alert">The download stopped: {state.message}.</Note>
          <QuietButton type="button" onClick={download}>
            Try again
          </QuietButton>
        </>
      )}
    </div>
  );
};

export default VoicePackSection;
