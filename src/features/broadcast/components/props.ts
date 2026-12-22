import type { EyesAttention } from "@blipit/scene3d/renderer/eyes/EyesView";
import type { EyesChoice } from "@blipit/scene3d/renderer/eyes/roles";
import type { Attention } from "@blipit/scene3d/renderer/seat/gaze";
import type { QualityLevel } from "@blipit/scene3d/renderer/types";
import type { PregameMoment } from "@blipit/scene3d/timeline/types";
import type { BoothLine, VoiceEngineKind } from "@feat/broadcast/booth/types";
import type { ClipView } from "@feat/broadcast/director/Director";
import type ManagerDecisionValuesPanel from "@feat/gameplay/components/GameControls/ManagerDecisionValuesPanel";
import type ManagerModeControls from "@feat/gameplay/components/GameControls/ManagerModeControls";
import type { PlayEvent } from "@feat/gameplay/context/index";
import type * as React from "react";

import type { IconName } from "./Icon";
import type { BroadcastSettings } from "./settings";
import type { TeamPair } from "./teamInk";

export interface PlaybackControls {
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  /** Finish the current play at once. Null when nothing is playing. */
  onSkip: (() => void) | null;
  /** Show the last play again. Null when there is nothing to replay. */
  onReplay: (() => void) | null;
  /** The introductions before the first pitch, while they are on. */
  pregame: PregameMoment | null;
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

/** Set while the best plays of a finished game are on screen. */
export interface HighlightControls {
  clip: ClipView;
  /** Plays from before the game was opened from a save are missing. */
  partial: boolean;
  onNext: () => void;
  onPrevious: () => void;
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

/** Watching from the stands. */
export interface SeatControls {
  /** The seat map is open, which on a narrow stage covers the lower half of the picture. */
  onCover: (covered: boolean) => void;
  onLook: (at: "play" | "screen") => void;
  attention: () => Attention;
  subscribe: (listener: () => void) => () => void;
}

/** Watching through the eyes of a player or an umpire. */
export interface EyesControls {
  /** The list of people is open, which on a narrow stage covers the lower half of the picture. */
  onCover: (covered: boolean) => void;
  /** Back to what they look at, after looking around. */
  onFollow: () => void;
  attention: () => EyesAttention;
  /** Whose eyes these are now, after any substitution. */
  choice: EyesChoice;
  subscribe: (listener: () => void) => () => void;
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
  /** With the announcers off nothing is spoken, so no voice is being tried out either. */
  muted?: boolean;
}

export interface ManagerControls {
  /** Null in spectator games, where nobody can manage but the AI can still be tuned. */
  controls: React.ComponentProps<typeof ManagerModeControls> | null;
  tuning: React.ComponentProps<typeof ManagerDecisionValuesPanel>;
}

interface MoreRow {
  id: string;
  icon: IconName;
  label: string;
  /** A short line under the label: what it does, or why it can't be used now. */
  note?: string;
}

/** Something to do now. The panel closes first. */
export interface MoreAction extends MoreRow {
  kind: "action";
  /** Null while it can't be used; the row stays, greyed out. */
  onPress: (() => void) | null;
}

/** One of a few ways, kept until changed. The panel stays open. */
export interface MoreChoice extends MoreRow {
  kind: "choice";
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}

export type MoreItem = MoreAction | MoreChoice;

export interface BroadcastOverlayProps {
  /** [away, home]. */
  teams: TeamPair;
  /** Latest play whose outcome is public; null before the first. */
  revealed: PlayEvent | null;
  /** The play whose pitch has got to the plate, maybe with its outcome still open. */
  thrown: PlayEvent | null;
  settings: BroadcastSettings;
  onSettingsChange: (patch: Partial<BroadcastSettings>) => void;
  playback: PlaybackControls;
  /** Set while a replay is on screen. */
  replay: ReplayControls | null;
  highlights: HighlightControls | null;
  /** Offered on the final card. Null when no play worth showing was seen. */
  onWatchHighlights: (() => void) | null;
  /** The broadcast is showing a play again by itself; the usual controls stay. */
  autoReplay?: boolean;
  /** One is on its way, with the wipe already crossing the picture. */
  replayComing?: boolean;
  fullscreen: FullscreenControls;
  /** Null where the browser cannot float the game. */
  floating: FloatingControls | null;
  /** Null in radio, which has no picture. */
  picture: PictureControls | null;
  /** Set while the viewer sits in the stands. */
  seat?: SeatControls | null;
  /** Set while the viewer sees through somebody's eyes. */
  eyes?: EyesControls | null;
  /** Why TV and the views from inside the park cannot be chosen on this device. Null when they can. */
  pictureProblem?: string | null;
  alerts: AlertControls;
  voice: VoiceControls;
  manager: ManagerControls;
  /** Extras behind the "More" button, in order. How to watch always comes last. */
  more?: readonly MoreItem[];
  /** Commentary line being spoken, for captions. */
  caption: BoothLine | null;
  reducedMotion: boolean;
  /** Offered on the final card. */
  onNewGame?: () => void;
  /** Career stats are still being written. */
  isCommitting?: boolean;
}
