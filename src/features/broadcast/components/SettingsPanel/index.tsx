import * as React from "react";

import AnnouncerField from "../AnnouncerField";
import Icon from "../Icon";
import OfflineSection from "../OfflineSection";
import type { AlertControls, PictureControls, VoiceControls } from "../props";
import QualityField from "../QualityField";
import type { BroadcastSettings, Watching } from "../settings";
import {
  CAMERA_OPTIONS,
  CHANNELS,
  effectiveVolume,
  PACING_OPTIONS,
  TIME_OPTIONS,
} from "../settings";
import { IconButton, SelectBox } from "../shared.styles";
import VoicePackSection from "../VoicePackSection";
import { Channel, Check, Field, Group, GroupTitle, Keys } from "./styles";

const SHORTCUT_HELP = [
  ["K", "Pause or play"],
  ["N", "Next play"],
  ["R", "Replay"],
  ["C", "Change camera"],
  ["F", "Full screen"],
] as const;
/** What C does inside the park, where there are no cameras to change. */
const C_IN_PARK: Partial<Record<Watching, string>> = {
  seat: "Look at the big screen",
  eyes: "Change person",
};
/** Radio has no picture to replay or to look around in. */
const shortcutHelp = (watching: Watching) =>
  SHORTCUT_HELP.filter(([key]) => watching !== "radio" || !"RC".includes(key)).map(
    ([key, action]) => [key, key === "C" ? (C_IN_PARK[watching] ?? action) : action],
  );

type Props = {
  settings: BroadcastSettings;
  onChange: (patch: Partial<BroadcastSettings>) => void;
  /** Null when there is no picture to set up. */
  picture: PictureControls | null;
  alerts: AlertControls;
  voice: VoiceControls;
  /** Shortcuts are only worth mentioning to someone who can press a key. */
  hasKeyboard: boolean;
};

type ChoiceKey = "pacing" | "camera" | "timeOfDay";

const SettingsPanel: React.FunctionComponent<Props> = ({
  settings,
  onChange,
  picture,
  alerts,
  voice,
  hasKeyboard,
}) => {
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
  const toggle = (key: "captions" | "shortcuts" | "replays", label: string) => (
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
        <GroupTitle>Commentary</GroupTitle>
        <AnnouncerField settings={settings} onChange={onChange} />
        {toggle("captions", "Captions")}
        <VoicePackSection voice={{ ...voice, muted: effectiveVolume(settings, "booth") === 0 }} />
      </Group>
      <Group>
        <GroupTitle>Broadcast</GroupTitle>
        {choice("pacing", "Speed", PACING_OPTIONS)}
        {settings.watching === "tv" && choice("camera", "Camera", CAMERA_OPTIONS)}
        {settings.watching === "tv" && toggle("replays", "Show replays automatically")}
        {hasKeyboard && (
          <>
            {toggle("shortcuts", "Keyboard shortcuts")}
            <Keys>
              {shortcutHelp(settings.watching).map(([key, action]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </Keys>
          </>
        )}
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
      {picture && (
        <Group>
          <GroupTitle>Picture</GroupTitle>
          <QualityField
            quality={settings.quality}
            picture={picture}
            onChange={(quality) => onChange({ quality })}
          />
          {choice("timeOfDay", "Time of day", TIME_OPTIONS)}
          <OfflineSection />
        </Group>
      )}
    </div>
  );
};

export default SettingsPanel;
