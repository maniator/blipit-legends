import * as React from "react";

import type { VoiceEngineKind } from "@feat/broadcast/booth/types";
import type { PackState } from "@feat/broadcast/booth/voice/pack";
import { useStudioVoices } from "@feat/broadcast/voices/useStudioVoices";

import type { VoiceControls } from "../props";
import { QuietButton } from "../shared.styles";
import { Buttons, Note, Progress, Status } from "./styles";

const KIND_LABELS: Record<VoiceEngineKind, string> = {
  recorded: "Recorded announcers",
  neural: "Studio voices",
  device: "This device's voice",
  silent: "No voice available",
};

const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

const failure = ({ message, noSpace }: Extract<PackState, { status: "failed" }>): string =>
  noSpace
    ? "There isn\u2019t enough free space on this device for the studio voices."
    : `The download stopped: ${message}.`;

type Props = {
  /** What the booth is using right now; left out where no game is on. */
  voice?: VoiceControls;
};

/** The studio voice download: the question, its progress and the way back to it. */
const VoicePackSection: React.FunctionComponent<Props> = ({ voice }) => {
  const { state, choice, recorded, canWait, connection, ...answers } = useStudioVoices();
  const { download, waitForWifi, decline, remove } = answers;
  const waiting = choice === "wifi" && connection !== "wifi";

  if (recorded)
    return (
      <div data-testid="broadcast-voices">
        <Note>
          The announcers are recorded, so there&rsquo;s nothing to download. Their voices were made
          with AI.
        </Note>
        {state.status === "ready" && (
          <QuietButton type="button" onClick={remove}>
            Remove the old studio voices ({megabytes(state.bytes)})
          </QuietButton>
        )}
      </div>
    );

  // Not a word about downloads before it is known that one is of any use.
  if (recorded === null && state.status === "available") return null;

  return (
    <div data-testid="broadcast-voices">
      {voice && (
        <Status>
          <span>Voice in use</span>
          <strong>{KIND_LABELS[voice.kind]}</strong>
        </Status>
      )}
      {voice?.reason && <Note>{voice.reason}</Note>}
      {voice && state.status === "unavailable" && (
        <Note>Studio voices can&rsquo;t be downloaded in this browser or on this site.</Note>
      )}
      {state.status === "available" && (
        <>
          <Note role={waiting ? "status" : undefined}>
            {waiting
              ? "The studio voices will download when you\u2019re on Wi-Fi with the game open."
              : "Studio voices sound more natural than this device\u2019s own. Download them once and they work offline too. You can play meanwhile."}
          </Note>
          <Buttons>
            <QuietButton type="button" onClick={download}>
              {choice === "yes" ? "Continue download" : "Download"} ({megabytes(state.bytes)})
            </QuietButton>
            {canWait && !waiting && (
              <QuietButton type="button" onClick={waitForWifi}>
                When I&rsquo;m on Wi-Fi
              </QuietButton>
            )}
            {(choice === "ask" || waiting) && (
              <QuietButton type="button" onClick={decline}>
                {waiting ? "Don\u2019t download" : "Not now"}
              </QuietButton>
            )}
          </Buttons>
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
            Downloading studio voices: {megabytes(state.loaded)} of {megabytes(state.bytes)}
          </Note>
          <QuietButton type="button" onClick={decline}>
            Stop download
          </QuietButton>
        </>
      )}
      {state.status === "ready" && (
        <>
          <Note role="status">Studio voices are downloaded ({megabytes(state.bytes)}).</Note>
          {voice?.kind === "device" && !voice.reason && !voice.muted && (
            <Note>
              This device is trying them out. If it&rsquo;s fast enough, they take over in the first
              few minutes.
            </Note>
          )}
          <QuietButton type="button" onClick={remove}>
            Remove studio voices
          </QuietButton>
        </>
      )}
      {state.status === "failed" && (
        <>
          <Note role="alert">{failure(state)}</Note>
          <Buttons>
            <QuietButton type="button" onClick={download}>
              Try again
            </QuietButton>
            <QuietButton type="button" onClick={decline}>
              Not now
            </QuietButton>
          </Buttons>
        </>
      )}
    </div>
  );
};

export default VoicePackSection;
