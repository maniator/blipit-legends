import * as React from "react";

import Icon from "../Icon";
import OfflineSection from "../OfflineSection";
import type { AlertControls, VoiceControls } from "../props";
import type { BroadcastSettings } from "../settings";
import {
  CAMERA_OPTIONS,
  CHANNELS,
  COMMENTARY_OPTIONS,
  PACING_OPTIONS,
  QUALITY_OPTIONS,
  TIME_OPTIONS,
} from "../settings";
import { IconButton, SelectBox } from "../shared.styles";
import VoicePackSection from "../VoicePackSection";
import { Channel, Check, Field, Group, GroupTitle } from "./styles";

type Props = {
  settings: BroadcastSettings;
  onChange: (patch: Partial<BroadcastSettings>) => void;
  alerts: AlertControls;
  voice: VoiceControls;
};

type ChoiceKey = "pacing" | "camera" | "commentary" | "quality" | "timeOfDay";

const SettingsPanel: React.FunctionComponent<Props> = ({ settings, onChange, alerts, voice }) => {
  const choice = (
    key: ChoiceKey,
    label: string,
    options: readonly { value: string; label: string }[],
  ) => (
    <Field>
      {label}
      <SelectBox value={settings[key]} onChange={(e) => onChange({ [key]: e.target.value })}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectBox>
    </Field>
  );
  const toggle = (key: "captions" | "shortcuts", label: string) => (
    <Check>
      {label}
      <input
        type="checkbox"
        checked={settings[key]}
        onChange={(e) => onChange({ [key]: e.target.checked })}
      />
    </Check>
  );

  return (
    <div data-testid="broadcast-settings">
      <Group>
        <GroupTitle>Broadcast</GroupTitle>
        {choice("pacing", "Speed", PACING_OPTIONS)}
        {choice("camera", "Camera", CAMERA_OPTIONS)}
        {choice("commentary", "Commentary", COMMENTARY_OPTIONS)}
        {toggle("captions", "Commentary captions")}
        {toggle("shortcuts", "Keyboard shortcuts (K, N, R, C, F)")}
      </Group>
      <Group>
        <GroupTitle>Sound</GroupTitle>
        {CHANNELS.map(({ value: channel, label }) => {
          const muted = settings.muted[channel];
          return (
            <Channel key={channel}>
              <span>{label}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={muted ? 0 : Math.round(settings.volumes[channel] * 100)}
                onChange={(e) => {
                  const volume = Number(e.target.value) / 100;
                  onChange({
                    volumes: { ...settings.volumes, [channel]: volume },
                    muted: { ...settings.muted, [channel]: false },
                  });
                }}
                aria-label={`${label} volume`}
              />
              <IconButton
                type="button"
                aria-pressed={muted}
                aria-label={`Mute ${label.toLowerCase()}`}
                onClick={() => onChange({ muted: { ...settings.muted, [channel]: !muted } })}
              >
                <Icon name={muted ? "muted" : "sound"} />
              </IconButton>
            </Channel>
          );
        })}
        <Channel>
          <span>Manager alerts</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={alerts.volume}
            onChange={alerts.onVolumeChange}
            aria-label="Manager alerts volume"
          />
          <IconButton
            type="button"
            aria-pressed={alerts.volume === 0}
            aria-label="Mute manager alerts"
            onClick={alerts.onToggleMute}
          >
            <Icon name={alerts.volume === 0 ? "muted" : "sound"} />
          </IconButton>
        </Channel>
      </Group>
      <Group>
        <GroupTitle>Commentary voices</GroupTitle>
        <VoicePackSection voice={voice} />
      </Group>
      <Group>
        <GroupTitle>Picture</GroupTitle>
        {choice("quality", "Graphics quality", QUALITY_OPTIONS)}
        {choice("timeOfDay", "Time of day", TIME_OPTIONS)}
        <OfflineSection />
      </Group>
    </div>
  );
};

export default SettingsPanel;
