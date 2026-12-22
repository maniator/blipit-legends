import * as React from "react";

import Icon from "../Icon";
import type { PlaybackControls } from "../props";
import type { BroadcastSettings, CameraChoice } from "../settings";
import { CAMERA_OPTIONS, PACING_OPTIONS } from "../settings";
import { IconButton, SelectBox } from "../shared.styles";
import { Bar, ManagerLabel, QuickSelects } from "./styles";

export type PanelName = "manager" | "settings" | "watch" | "more";

type Props = {
  playback: PlaybackControls;
  settings: BroadcastSettings;
  onSettingsChange: (patch: Partial<BroadcastSettings>) => void;
  /** False in spectator games, where the panel only tunes the AI. */
  canManage: boolean;
  gameOver: boolean;
  /** There are extras to list. */
  hasMore: boolean;
  openPanel: PanelName | null;
  onTogglePanel: (panel: PanelName) => void;
};

const TransportBar: React.FunctionComponent<Props> = ({
  playback,
  settings,
  onSettingsChange,
  canManage,
  gameOver,
  hasMore,
  openPanel,
  onTogglePanel,
}) => {
  const { paused, onPausedChange, onSkip, onReplay } = playback;
  const pauseLabel = paused ? "Resume" : "Pause";
  const watchLabel = settings.watching === "seat" ? "Change seat" : "Ways to watch";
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
      {settings.watching !== "radio" && (
        <IconButton
          type="button"
          onClick={onReplay ?? undefined}
          disabled={!onReplay}
          aria-label="Replay the last play"
          title="Replay"
        >
          <Icon name="replay" />
        </IconButton>
      )}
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
        {settings.watching === "tv" && (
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
        )}
      </QuickSelects>
      <IconButton
        type="button"
        onClick={() => onTogglePanel("watch")}
        aria-expanded={openPanel === "watch"}
        aria-label={watchLabel}
        title="Watch on TV, listen on the radio, or sit in the stands"
      >
        <Icon name="watch" />
        <ManagerLabel>{settings.watching === "seat" ? "Change seat" : "Watch"}</ManagerLabel>
      </IconButton>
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
      {hasMore && (
        <IconButton
          type="button"
          onClick={() => onTogglePanel("more")}
          aria-expanded={openPanel === "more"}
          aria-label="More"
          title="More"
        >
          <Icon name="more" />
        </IconButton>
      )}
    </Bar>
  );
};

export default TransportBar;
