import type { BoothLine } from "@feat/broadcast/booth/types";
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
  manager: ManagerControls;
  /** Commentary line being spoken, for captions. */
  caption: BoothLine | null;
  reducedMotion: boolean;
  /** Offered on the final card. */
  onNewGame?: () => void;
  /** Career stats are still being written. */
  isCommitting?: boolean;
}
