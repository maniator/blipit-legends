import * as React from "react";

import Icon from "../Icon";
import type { FullscreenControls, PlaybackControls } from "../props";
import type { BroadcastSettings, CameraChoice } from "../settings";
import { CAMERA_OPTIONS, PACING_OPTIONS } from "../settings";
import { IconButton, SelectBox } from "../shared.styles";
import { Bar, ManagerLabel, QuickSelects } from "./styles";

export type PanelName = "manager" | "settings";

type Props = {
  playback: PlaybackControls;
  fullscreen: FullscreenControls;
  settings: BroadcastSettings;
  onSettingsChange: (patch: Partial<BroadcastSettings>) => void;
  /** False in spectator games, where the panel only tunes the AI. */
  canManage: boolean;
  gameOver: boolean;
  openPanel: PanelName | null;
  onTogglePanel: (panel: PanelName) => void;
};

const TransportBar: React.FunctionComponent<Props> = ({
  playback,
  fullscreen,
  settings,
  onSettingsChange,
  canManage,
  gameOver,
  openPanel,
  onTogglePanel,
}) => {
  const { paused, onPausedChange, onSkip, onReplay } = playback;
  const pauseLabel = paused ? "Resume" : "Pause";
  const fullscreenLabel = fullscreen.active ? "Exit full screen" : "Full screen";
  const managerLabel = canManage ? "Manager" : "Simulation";
  return (
    <Bar role="toolbar" aria-label="Broadcast controls" data-testid="broadcast-transport">
      <IconButton
        type="button"
        onClick={() => onPausedChange(!paused)}
        disabled={gameOver}
        aria-label={pauseLabel}
        title={pauseLabel}
      >
        <Icon name={paused ? "play" : "pause"} />
      </IconButton>
      <IconButton
        type="button"
        onClick={onSkip ?? undefined}
        disabled={!onSkip}
        aria-label="Skip to the end of this play"
        title="Skip play"
      >
        <Icon name="skip" />
      </IconButton>
      <IconButton
        type="button"
        onClick={onReplay ?? undefined}
        disabled={!onReplay}
        aria-label="Replay the last play"
        title="Replay"
      >
        <Icon name="replay" />
      </IconButton>
      <QuickSelects>
        <SelectBox
          value={settings.pacing}
          onChange={(e) =>
            onSettingsChange({ pacing: e.target.value as BroadcastSettings["pacing"] })
          }
          aria-label="Broadcast speed"
        >
          {PACING_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectBox>
        <SelectBox
          value={settings.camera}
          onChange={(e) => onSettingsChange({ camera: e.target.value as CameraChoice })}
          aria-label="Camera"
        >
          {CAMERA_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectBox>
      </QuickSelects>
      <IconButton
        type="button"
        onClick={() => onTogglePanel("manager")}
        aria-expanded={openPanel === "manager"}
        aria-label={managerLabel}
        title={managerLabel}
      >
        <Icon name="manager" />
        <ManagerLabel>{managerLabel}</ManagerLabel>
      </IconButton>
      <IconButton
        type="button"
        onClick={() => onTogglePanel("settings")}
        aria-expanded={openPanel === "settings"}
        aria-label="Broadcast settings"
        title="Settings"
      >
        <Icon name="settings" />
      </IconButton>
      <IconButton
        type="button"
        onClick={fullscreen.onToggle}
        aria-label={fullscreenLabel}
        title={fullscreenLabel}
      >
        <Icon name={fullscreen.active ? "shrink" : "expand"} />
      </IconButton>
    </Bar>
  );
};

export default TransportBar;
