import * as React from "react";

import { packStatus, subscribePack } from "@feat/gameplay/broadcast/commentary/pack/controller";
import { PACK_MIB } from "@feat/gameplay/broadcast/commentary/pack/protocol";
import { personalities } from "@feat/gameplay/broadcast/commentary/personalities";
import type { Role } from "@feat/gameplay/broadcast/commentary/types";
import {
  boothKiB,
  getBoothStatus,
  subscribeBooth,
} from "@feat/gameplay/broadcast/commentary/voiceBank";
import { Button } from "@feat/gameplay/components/GameControls/styles";
import {
  useAnnouncer,
  useCommentaryStyle,
  useVoicePack,
} from "@feat/gameplay/hooks/useCommentaryStyle";
import { useNeuralVoices } from "@feat/gameplay/hooks/useNeuralVoices";
import { previewAnnouncer } from "@feat/gameplay/utils/announce";
import styled from "styled-components";
import { useLocalStorage } from "usehooks-ts";

import { NeuralControls } from "./NeuralControls";
import { SoundLevel, ViewSelect } from "./styles";

const VoiceRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  padding-bottom: ${({ theme }) => theme.spacing.sm};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderPanel};
  & select {
    flex: 1;
    min-width: 0;
  }
  & button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: ${({ theme }) => theme.spacing.sm};
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
  & button:disabled {
    color: ${({ theme }) => theme.colors.textDimmer};
    cursor: default;
  }
  & button:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
  }
`;

const labels = { lead: "Play-by-play", analyst: "Color commentator" };
const ready = () => packStatus().phase === "ready";
const feedback = {
  done: "",
  busy: "A call is in progress. Try again between plays.",
  muted: "Turn up the volume to hear this voice.",
  unavailable: "Preview unavailable. Try a different voice.",
};

interface Props {
  stopPreview: React.RefObject<(() => void) | undefined>;
}

export function BoothControls({ stopPreview }: Props) {
  const [style, setStyle] = useCommentaryStyle();
  const [recorded, setRecorded] = useVoicePack();
  const { neural, pair, setNeural } = useNeuralVoices();
  const installed = React.useSyncExternalStore(subscribePack, ready);
  const local = recorded && neural && installed;
  const [master] = useLocalStorage("announcementVolume", 1);
  const status = React.useSyncExternalStore(subscribeBooth, getBoothStatus);
  const [playing, setPlaying] = React.useState<Role>();
  const [message, setMessage] = React.useState("");
  const channels = { lead: useAnnouncer("lead"), analyst: useAnnouncer("analyst") };
  const notice = {
    off: "Studio needs Normal, Realistic or Slow speed and a studio voice.",
    loading: "Loading voices… Select Device to cancel.",
    ready: channels.lead.voices.length
      ? "Studio calls ready. Device reads names and scores."
      : "Studio calls ready. No device voices listed. Names and scores may be silent.",
    gesture: "Tap to enable studio voices.",
    unavailable: "Studio voices unavailable. Using device speech.",
    local: "Studio recordings unavailable. Local voices can still play.",
  }[status];

  function preview(role: Role) {
    stopPreview.current?.();
    if (playing === role) return;
    setMessage("");
    setPlaying(role);
    stopPreview.current = previewAnnouncer(role, {
      recorded,
      onFinish(result) {
        setPlaying(undefined);
        setMessage(feedback[result]);
      },
    });
  }

  return (
    <>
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
      <SoundLevel>
        Voices
        <ViewSelect
          aria-label={style === "tv" ? "TV voices" : "Radio voices"}
          data-testid="commentary-voices"
          value={recorded ? (neural ? "neural" : "studio") : "device"}
          onChange={(event) => {
            stopPreview.current?.();
            setRecorded(event.target.value !== "device");
            setNeural(event.target.value === "neural");
          }}
        >
          <option value="device">Device</option>
          <option value="studio">Studio + device ({boothKiB} KiB)</option>
          <option value="neural">Neural ({PACK_MIB} MiB)</option>
        </ViewSelect>
      </SoundLevel>
      {recorded && (!neural || status === "gesture" || status === "unavailable") && (
        <small role="status">{notice}</small>
      )}
      {recorded && neural && <NeuralControls />}
      {!master && <small>Turn up Announcement volume to hear previews.</small>}
      {(["lead", "analyst"] as const).map((role) => {
        const { channel, voices, setVoice, setLevel } = channels[role];
        const label = labels[role];
        const active = playing === role;
        const muted = !master || !channel.level;
        const waiting = recorded && !channel.voice && (status === "loading" || status === "off");
        return (
          <React.Fragment key={role}>
            <SoundLevel>
              {label}
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                aria-label={`${label} volume`}
                value={channel.level}
                aria-valuetext={`${Math.round(channel.level * 100)}%`}
                onChange={(event) => setLevel(Number(event.target.value))}
              />
              <span>{channel.level ? `${Math.round(channel.level * 100)}%` : "Off"}</span>
            </SoundLevel>
            <VoiceRow>
              <ViewSelect
                aria-label={`${label} voice`}
                value={!recorded && channel.voice === "device" ? "" : channel.voice}
                onChange={(event) => {
                  setMessage("");
                  setVoice(event.target.value);
                }}
              >
                {recorded && (
                  <option value="">
                    {local ? "Neural" : "Studio"} · {personalities[local ? pair : "classic"][role]}
                  </option>
                )}
                <option value={recorded ? "device" : ""}>Device · Auto</option>
                {voices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name}
                    {voice.localService ? "" : " (online)"}
                  </option>
                ))}
              </ViewSelect>
              <Button
                $variant="home"
                type="button"
                disabled={muted || waiting}
                aria-label={
                  active ? `Stop ${label.toLowerCase()} preview` : `Preview ${label.toLowerCase()}`
                }
                onClick={() => preview(role)}
              >
                {active ? "Stop" : "Preview"}
              </Button>
            </VoiceRow>
          </React.Fragment>
        );
      })}
      {message && <small role="status">{message}</small>}
    </>
  );
}
