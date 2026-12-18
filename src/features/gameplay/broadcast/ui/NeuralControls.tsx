import * as React from "react";

import {
  downloadPack,
  packStatus,
  removePack,
  stopPack,
  subscribePack,
} from "@feat/gameplay/broadcast/commentary/pack/controller";
import { PACK_MIB } from "@feat/gameplay/broadcast/commentary/pack/protocol";
import { personalities } from "@feat/gameplay/broadcast/commentary/personalities";
import { Button } from "@feat/gameplay/components/GameControls/styles";
import { useNeuralVoices } from "@feat/gameplay/hooks/useNeuralVoices";
import { cancelAnnouncements } from "@feat/gameplay/utils/announce";
import styled from "styled-components";

import { SoundLevel, ViewSelect } from "./styles";

const Details = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.spacing.sm};
  padding-bottom: ${({ theme }) => theme.spacing.sm};
  & a {
    color: ${({ theme }) => theme.colors.textLink};
  }
  & select {
    flex: 1;
  }
  & progress {
    width: 100%;
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
  }
  & button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    white-space: normal;
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
  & :is(button, a):focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
  }
`;

export function NeuralControls() {
  const { pair, setPair } = useNeuralVoices();
  const { phase, percent } = React.useSyncExternalStore(subscribePack, packStatus);
  const installing = phase === "downloading" || phase === "checking";
  const retry = ["unavailable", "storage", "stopped"].includes(phase);
  const notice = {
    off: "Turn up announcements and select a booth voice at Normal, Realistic or Slow speed.",
    unsupported: "This browser lacks local speech support. Choose Studio or Device.",
    available: "Download the voices once to use them offline.",
    checking: "Checking saved voices…",
    downloading:
      percent === 100 ? "Starting the local voices…" : "Downloading and checking voices…",
    ready: "Neural voices ready. Late calls use Studio or device speech.",
    unavailable: "The pack could not start. Check your connection and retry, or choose Studio.",
    storage: "Check available storage and allow site data, then try again.",
    stopped: "Stopped. You can reuse any verified files.",
    clearing: "Removing saved voices…",
  }[phase];
  function remove() {
    cancelAnnouncements();
    void removePack();
  }
  return (
    <Details>
      <SoundLevel>
        Booth
        <ViewSelect
          data-testid="neural-pair"
          aria-label="Announcer pairing"
          value={pair}
          disabled={phase === "downloading" || phase === "clearing"}
          onChange={(event) => setPair(event.target.value)}
        >
          {Object.entries(personalities).map(([key, names]) => (
            <option value={key} key={key}>
              {names.lead} &amp; {names.analyst}
            </option>
          ))}
        </ViewSelect>
      </SoundLevel>
      <small role="status" data-testid="neural-status">
        {notice}
      </small>
      {installing && (
        <progress aria-label="Voice pack progress" max={100} value={percent}>
          {percent}%
        </progress>
      )}
      {(phase === "available" || retry) && (
        <>
          <small>
            KittenTTS from Hugging Face and local speech tools use about {PACK_MIB} MiB. Voices are
            generated on this device.{" "}
            <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noreferrer">
              Apache 2.0 model license
            </a>
          </small>
          <Button
            type="button"
            $variant="home"
            data-testid="neural-download"
            onClick={downloadPack}
          >
            {retry ? "Retry download" : "Download voices"} ({PACK_MIB} MiB)
          </Button>
        </>
      )}
      {installing && (
        <Button type="button" $variant="home" onClick={stopPack}>
          {phase === "downloading" ? "Cancel download" : "Stop loading"}
        </Button>
      )}
      {(phase === "ready" || retry || phase === "off") && (
        <Button type="button" $variant="home" onClick={remove}>
          Remove pack
        </Button>
      )}
    </Details>
  );
}
