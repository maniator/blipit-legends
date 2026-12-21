import * as React from "react";

import type { AudioChannel } from "@feat/broadcast/audio/types";
import type { CommentaryStyle } from "@feat/broadcast/booth/types";
import type { QualityLevel, TimeOfDay } from "@feat/broadcast/renderer/types";
import type { Pacing, ShotKind } from "@feat/broadcast/timeline/types";
import { useLocalStorage } from "usehooks-ts";

export type CameraChoice = "auto" | "free" | ShotKind;
export type QualityChoice = "auto" | QualityLevel;

/** Viewer preferences for 3D Broadcast. Independent of Classic's speed and volumes. */
export interface BroadcastSettings {
  pacing: Pacing;
  camera: CameraChoice;
  quality: QualityChoice;
  timeOfDay: TimeOfDay;
  commentary: CommentaryStyle;
  captions: boolean;
  /** Single-letter shortcuts; can be turned off for speech-input users. */
  shortcuts: boolean;
  volumes: Record<AudioChannel, number>;
  muted: Record<AudioChannel, boolean>;
}

type Option<T> = { value: T; label: string };

export const PACING_OPTIONS: Option<Pacing>[] = [
  { value: "realistic", label: "Realistic" },
  { value: "brisk", label: "Brisk" },
  { value: "fast", label: "Fast" },
  { value: "instant", label: "Instant" },
];

export const CAMERA_OPTIONS: Option<CameraChoice>[] = [
  { value: "auto", label: "Broadcast director" },
  { value: "center_field", label: "Center field" },
  { value: "behind_plate", label: "Behind the plate" },
  { value: "behind_pitcher", label: "Behind the pitcher" },
  { value: "infield_action", label: "Infield" },
  { value: "wide", label: "Wide" },
  { value: "overview", label: "Overhead" },
  { value: "free", label: "Free view" },
];

export const QUALITY_OPTIONS: Option<QualityChoice>[] = [
  { value: "auto", label: "Automatic" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "ultra", label: "Ultra (full resolution)" },
];

export const TIME_OPTIONS: Option<TimeOfDay>[] = [
  { value: "day", label: "Day" },
  { value: "sunset", label: "Sunset" },
  { value: "night", label: "Night" },
];

export const COMMENTARY_OPTIONS: Option<CommentaryStyle>[] = [
  { value: "television", label: "Television" },
  { value: "radio", label: "Radio" },
];

export const CHANNELS: Option<AudioChannel>[] = [
  { value: "booth", label: "Commentary" },
  { value: "crowd", label: "Crowd" },
  { value: "effects", label: "Field sounds" },
  { value: "music", label: "Stadium music" },
  { value: "pa", label: "PA announcer" },
];

export const DEFAULT_BROADCAST_SETTINGS: BroadcastSettings = {
  pacing: "realistic",
  camera: "auto",
  quality: "auto",
  timeOfDay: "day",
  commentary: "television",
  captions: false,
  shortcuts: true,
  volumes: { booth: 1, crowd: 0.7, effects: 0.8, music: 0.6, pa: 0.6 },
  muted: { booth: false, crowd: false, effects: false, music: false, pa: false },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const pick = <T>(options: Option<T>[], value: unknown, fallback: T): T =>
  options.find((option) => option.value === value)?.value ?? fallback;

const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

/** Replaces anything missing or invalid with its default, so old or edited storage is safe. */
export const sanitizeBroadcastSettings = (raw: unknown): BroadcastSettings => {
  const source = isRecord(raw) ? raw : {};
  const volumes = isRecord(source.volumes) ? source.volumes : {};
  const muted = isRecord(source.muted) ? source.muted : {};
  const defaults = DEFAULT_BROADCAST_SETTINGS;
  const result: BroadcastSettings = {
    pacing: pick(PACING_OPTIONS, source.pacing, defaults.pacing),
    camera: pick(CAMERA_OPTIONS, source.camera, defaults.camera),
    quality: pick(QUALITY_OPTIONS, source.quality, defaults.quality),
    timeOfDay: pick(TIME_OPTIONS, source.timeOfDay, defaults.timeOfDay),
    commentary: pick(COMMENTARY_OPTIONS, source.commentary, defaults.commentary),
    captions: flag(source.captions, defaults.captions),
    shortcuts: flag(source.shortcuts, defaults.shortcuts),
    volumes: { ...defaults.volumes },
    muted: { ...defaults.muted },
  };
  for (const { value: channel } of CHANNELS) {
    const volume = volumes[channel];
    if (typeof volume === "number" && volume >= 0 && volume <= 1) result.volumes[channel] = volume;
    result.muted[channel] = flag(muted[channel], defaults.muted[channel]);
  }
  return result;
};

/** What the mixer should play for a channel right now. */
export const effectiveVolume = (settings: BroadcastSettings, channel: AudioChannel): number =>
  settings.muted[channel] ? 0 : settings.volumes[channel];

export const nextCamera = (camera: CameraChoice): CameraChoice => {
  const index = CAMERA_OPTIONS.findIndex((option) => option.value === camera);
  return CAMERA_OPTIONS[(index + 1) % CAMERA_OPTIONS.length].value;
};

/** Persisted preferences plus a patch-style setter. */
export const useBroadcastSettings = (): [
  BroadcastSettings,
  (patch: Partial<BroadcastSettings>) => void,
] => {
  const [stored, setStored] = useLocalStorage<BroadcastSettings>(
    "broadcastSettings",
    DEFAULT_BROADCAST_SETTINGS,
  );
  const settings = React.useMemo(() => sanitizeBroadcastSettings(stored), [stored]);
  const update = React.useCallback(
    (patch: Partial<BroadcastSettings>) =>
      setStored((previous) => ({ ...sanitizeBroadcastSettings(previous), ...patch })),
    [setStored],
  );
  return [settings, update];
};
