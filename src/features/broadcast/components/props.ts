import type { BoothLine, VoiceEngineKind } from "@feat/broadcast/booth/types";
import type { QualityLevel } from "@feat/broadcast/renderer/types";
import type ManagerDecisionValuesPanel from "@feat/gameplay/components/GameControls/ManagerDecisionValuesPanel";
import type ManagerModeControls from "@feat/gameplay/components/GameControls/ManagerModeControls";
import type { PlayEvent } from "@feat/gameplay/context/index";
import type * as React from "react";

import type { BroadcastSettings } from "./settings";
import type { TeamPair } from "./teamInk";

export interface PlaybackControls {
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  /** Finish the current play at once. Null when nothing is playing. */
  onSkip: (() => void) | null;
  /** Show the last play again. Null when there is nothing to replay. */
  onReplay: (() => void) | null;
  /** The latest result is known but its play has not finished. */
  unfolding: boolean;
}

export interface ReplayControls {
  /** 0–1 through the clip. */
  position: number;
  onSeek: (position: number) => void;
  rate: number;
  onRateChange: (rate: number) => void;
  onExit: () => void;
}

export interface FullscreenControls {
  active: boolean;
  onToggle: () => void;
}

/** What is being drawn, for the settings panel. */
export interface PictureControls {
  /** The level Automatic picked for this device. */
  autoLevel: QualityLevel;
  /** Pixels drawn right now; Automatic changes this while playing. Null before the first frame. */
  size: () => { width: number; height: number } | null;
  /** Puts the free camera back where it starts. */
  onResetView: () => void;
}

/** Photo mode: the moment stands still while the viewer frames and keeps a picture. */
export interface PhotoControls {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The picture on screen in full detail, without any graphics. Throws when it cannot be drawn. */
  take: () => HTMLCanvasElement;
  /** Vertical angle of the lens in degrees. */
  lens: () => number;
  onLensChange: (fov: number) => void;
}

/** The browser's Picture-in-Picture window. */
export interface FloatingControls {
  active: boolean;
  failed: boolean;
  onToggle: () => void;
}

/** Classic's alert sounds: the chime when a decision is waiting. */
export interface AlertControls {
  volume: number;
  onVolumeChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleMute: () => void;
}

export interface VoiceControls {
  kind: VoiceEngineKind;
  /** Why the booth is not using the studio voices, when it gave them up by itself. */
  reason: string | null;
}

export interface ManagerControls {
  /** Null in spectator games, where nobody can manage but the AI can still be tuned. */
  controls: React.ComponentProps<typeof ManagerModeControls> | null;
  tuning: React.ComponentProps<typeof ManagerDecisionValuesPanel>;
}

export interface BroadcastOverlayProps {
  /** [away, home]. */
  teams: TeamPair;
  /** Latest play whose outcome is public; null before the first. */
  revealed: PlayEvent | null;
  settings: BroadcastSettings;
  onSettingsChange: (patch: Partial<BroadcastSettings>) => void;
  playback: PlaybackControls;
  /** Set while a replay is on screen. */
  replay: ReplayControls | null;
  fullscreen: FullscreenControls;
  /** Null where the browser cannot float the game. */
  floating: FloatingControls | null;
  picture: PictureControls;
  photo: PhotoControls;
  alerts: AlertControls;
  voice: VoiceControls;
  manager: ManagerControls;
  /** Commentary line being spoken, for captions. */
  caption: BoothLine | null;
  reducedMotion: boolean;
  /** Offered on the final card. */
  onNewGame?: () => void;
  /** Career stats are still being written. */
  isCommitting?: boolean;
}
