import * as React from "react";

import type { EyesChoice } from "@blipit/scene3d/renderer/eyes/roles";
import { isEyesRole } from "@blipit/scene3d/renderer/eyes/roles";
import type { SeatChoice } from "@blipit/scene3d/renderer/seat/seats";
import type { QualityLevel, TimeOfDay } from "@blipit/scene3d/renderer/types";
import type { Pacing, ShotKind } from "@blipit/scene3d/timeline/types";
import { isTimeOfDay } from "@shared/utils/timeOfDay";
import { useLocalStorage } from "usehooks-ts";

import type { AudioChannel } from "../audio/types";
import type { CommentaryStyle, VoiceEngineKind } from "../booth/types";

export type CameraChoice = "auto" | "free" | ShotKind;
export type QualityChoice = "auto" | QualityLevel;
/** The player's answer about downloading the studio voices. "wifi" waits for Wi-Fi. */
export type VoiceChoice = "ask" | "wifi" | "yes" | "no";
export type AnnouncerChoice = CommentaryStyle | "off";
/** How to follow the game: television, sound alone, a seat in the stands, or somebody's own eyes. */
export type Watching = "tv" | "radio" | "seat" | "eyes";

/** Viewer preferences for 3D Broadcast. Independent of Classic's speed and volumes. */
export interface BroadcastSettings {
  watching: Watching;
  /** The announcers last used with each way of watching, once it has been left. */
  announcers: Partial<Record<Watching, AnnouncerChoice>>;
  /** Where the viewer sits. Null until they have chosen. */
  seat: SeatChoice | null;
  /** Through whose eyes the viewer watches. Null until they have chosen. */
  eyes: EyesChoice | null;
  pacing: Pacing;
  camera: CameraChoice;
  /** Slow-motion replays of big plays without being asked. */
  replays: boolean;
  quality: QualityChoice;
  /** For games saved before they had a time of their own. Nothing changes it any more. */
  timeOfDay: TimeOfDay;
  commentary: CommentaryStyle;
  studioVoices: VoiceChoice;
  captions: boolean;
  /** Single-letter shortcuts; can be turned off for speech-input users. */
  shortcuts: boolean;
  volumes: Record<AudioChannel, number>;
  muted: Record<AudioChannel, boolean>;
}

type Option<T> = { value: T; label: string };

export const WATCH_OPTIONS: Option<Watching>[] = [
  { value: "tv", label: "TV" },
  { value: "radio", label: "Radio" },
  { value: "seat", label: "A seat in the park" },
  { value: "eyes", label: "A player or umpire" },
];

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

const COMMENTARY_OPTIONS: Option<CommentaryStyle>[] = [
  { value: "television", label: "Television" },
  { value: "radio", label: "Radio" },
];

export const ANNOUNCER_OPTIONS: Option<AnnouncerChoice>[] = [
  ...COMMENTARY_OPTIONS,
  { value: "off", label: "Off" },
];

const VOICE_CHOICES: VoiceChoice[] = ["ask", "wifi", "yes", "no"];

export const CHANNELS: Option<AudioChannel>[] = [
  { value: "booth", label: "Commentary" },
  { value: "crowd", label: "Crowd" },
  { value: "effects", label: "Field sounds" },
  { value: "music", label: "Stadium music" },
  { value: "pa", label: "PA announcer" },
];

export const DEFAULT_BROADCAST_SETTINGS: BroadcastSettings = {
  watching: "tv",
  announcers: {},
  seat: null,
  eyes: null,
  pacing: "realistic",
  camera: "auto",
  replays: true,
  quality: "auto",
  timeOfDay: "day",
  commentary: "television",
  studioVoices: "ask",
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

const seatOf = (value: unknown): SeatChoice | null => {
  if (!isRecord(value)) return null;
  const { section, row, place } = value;
  const share = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;
  if (!Number.isInteger(section) || (section as number) < 0 || !share(row) || !share(place))
    return null;
  return { section: section as number, row, place };
};

const eyesOf = (value: unknown): EyesChoice | null => {
  if (!isRecord(value)) return null;
  const { kind, role, team, id } = value;
  if (kind === "role" && isEyesRole(role)) return { kind, role };
  if (kind === "player" && (team === 0 || team === 1) && typeof id === "string")
    return { kind, team, id };
  return null;
};

/** Replaces anything missing or invalid with its default, so old or edited storage is safe. */
export const sanitizeBroadcastSettings = (raw: unknown): BroadcastSettings => {
  const source = isRecord(raw) ? raw : {};
  const volumes = isRecord(source.volumes) ? source.volumes : {};
  const muted = isRecord(source.muted) ? source.muted : {};
  const defaults = DEFAULT_BROADCAST_SETTINGS;
  const result: BroadcastSettings = {
    watching: pick(WATCH_OPTIONS, source.watching, defaults.watching),
    announcers: {},
    seat: seatOf(source.seat),
    eyes: eyesOf(source.eyes),
    pacing: pick(PACING_OPTIONS, source.pacing, defaults.pacing),
    camera: pick(CAMERA_OPTIONS, source.camera, defaults.camera),
    replays: flag(source.replays, defaults.replays),
    quality: pick(QUALITY_OPTIONS, source.quality, defaults.quality),
    timeOfDay: isTimeOfDay(source.timeOfDay) ? source.timeOfDay : defaults.timeOfDay,
    commentary: pick(COMMENTARY_OPTIONS, source.commentary, defaults.commentary),
    studioVoices:
      VOICE_CHOICES.find((choice) => choice === source.studioVoices) ?? defaults.studioVoices,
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
  const announcers = isRecord(source.announcers) ? source.announcers : {};
  for (const { value: way } of WATCH_OPTIONS) {
    const known = ANNOUNCER_OPTIONS.find(({ value }) => value === announcers[way]);
    if (known) result.announcers[way] = known.value;
  }
  return result;
};

/** What the mixer should play for a channel right now. */
export const effectiveVolume = (settings: BroadcastSettings, channel: AudioChannel): number =>
  settings.muted[channel] ? 0 : settings.volumes[channel];

/** The game says when it is played. The setting is left for games saved before they had a time. */
export const timeOfDayOf = (
  game: { timeOfDay?: TimeOfDay },
  settings: Pick<BroadcastSettings, "timeOfDay">,
): TimeOfDay => game.timeOfDay ?? settings.timeOfDay;

/** "Off" is the commentary channel muted, so this and the volume control always agree. */
export const announcerChoice = (settings: BroadcastSettings): AnnouncerChoice =>
  effectiveVolume(settings, "booth") === 0 ? "off" : settings.commentary;

/** Inside the ballpark, where there are no television graphics, cameras or replays by themselves. */
export const isInPark = (watching: Watching): boolean => watching === "seat" || watching === "eyes";

/**
 * Radio can be followed without looking, as long as its voice may speak behind another app.
 * Browsers silence the device's own voice there, and at Instant pace nobody speaks at all. On the
 * radio any announcers will do, and even the park alone; in the park there is something to look at.
 */
export const playsAsRadio = (settings: BroadcastSettings, voice: VoiceEngineKind): boolean => {
  const { watching, pacing } = settings;
  if (isInPark(watching) || pacing === "instant") return false;
  const announcers = announcerChoice(settings);
  if (watching === "radio" && announcers === "off") return true;
  if (watching === "tv" && announcers !== "radio") return false;
  return voice !== "device" && voice !== "silent";
};

export const chooseAnnouncers = (
  settings: BroadcastSettings,
  choice: AnnouncerChoice,
): Partial<BroadcastSettings> => {
  const muted = { ...settings.muted, booth: choice === "off" };
  if (choice === "off") return { muted };
  const { volumes } = settings;
  const booth = volumes.booth || DEFAULT_BROADCAST_SETTINGS.volumes.booth;
  return { commentary: choice, muted, volumes: { ...volumes, booth } };
};

/**
 * Another way to follow the game, with the sound that belongs to it. The announcers are only the
 * starting point: somebody may well bring a radio to the ballpark, and finds it again next time.
 */
export const chooseWatching = (
  settings: BroadcastSettings,
  watching: Watching,
): Partial<BroadcastSettings> => {
  if (watching === settings.watching) return {};
  const usual = { tv: "television", radio: "radio", seat: "off", eyes: "off" } as const;
  const announcers = { ...settings.announcers, [settings.watching]: announcerChoice(settings) };
  return {
    watching,
    announcers,
    ...chooseAnnouncers(settings, announcers[watching] ?? usual[watching]),
  };
};

export const nextCamera = (camera: CameraChoice): CameraChoice => {
  const index = CAMERA_OPTIONS.findIndex((option) => option.value === camera);
  return CAMERA_OPTIONS[(index + 1) % CAMERA_OPTIONS.length].value;
};

export const BROADCAST_SETTINGS_KEY = "broadcastSettings";

/** Persisted preferences plus a patch-style setter. */
export const useBroadcastSettings = (): [
  BroadcastSettings,
  (patch: Partial<BroadcastSettings>) => void,
] => {
  const [stored, setStored] = useLocalStorage<BroadcastSettings>(
    BROADCAST_SETTINGS_KEY,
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
