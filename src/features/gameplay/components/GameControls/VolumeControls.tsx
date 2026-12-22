import * as React from "react";

import type { CrowdVolume } from "@feat/gameplay/hooks/useCrowdVolume";
import Icon from "@shared/components/Icon";

import { RangeInput, VolumeIcon, VolumeRow } from "./styles";

type Props = {
  announcementVolume: number;
  alertVolume: number;
  onAnnouncementVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAlertVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleAnnouncementMute: () => void;
  onToggleAlertMute: () => void;
  /** Crowd sound belongs to a game in the Classic view; elsewhere there is nothing to set. */
  crowd?: CrowdVolume;
};

const VolumeControls: React.FunctionComponent<Props> = ({
  announcementVolume,
  alertVolume,
  onAnnouncementVolumeChange,
  onAlertVolumeChange,
  onToggleAnnouncementMute,
  onToggleAlertMute,
  crowd,
}) => (
  <>
    <VolumeRow>
      <VolumeIcon
        type="button"
        onClick={onToggleAnnouncementMute}
        title={announcementVolume === 0 ? "Unmute announcements" : "Mute announcements"}
        aria-label={announcementVolume === 0 ? "Unmute announcements" : "Mute announcements"}
      >
        <Icon name={announcementVolume === 0 ? "mute" : "sound"} />
      </VolumeIcon>
      <RangeInput
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={announcementVolume}
        onChange={onAnnouncementVolumeChange}
        aria-label="Announcement volume"
      />
    </VolumeRow>
    <VolumeRow>
      <VolumeIcon
        type="button"
        onClick={onToggleAlertMute}
        title={alertVolume === 0 ? "Unmute music" : "Mute music"}
        aria-label={alertVolume === 0 ? "Unmute music" : "Mute music"}
      >
        <Icon name={alertVolume === 0 ? "mute" : "music"} />
      </VolumeIcon>
      <RangeInput
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={alertVolume}
        onChange={onAlertVolumeChange}
        aria-label="Music volume"
      />
    </VolumeRow>
    {crowd && (
      <VolumeRow>
        <VolumeIcon
          type="button"
          onClick={crowd.onToggle}
          title={crowd.volume === 0 ? "Turn on crowd" : "Mute crowd"}
          aria-label={crowd.volume === 0 ? "Turn on crowd" : "Mute crowd"}
        >
          <Icon name={crowd.volume === 0 ? "mute" : "crowd"} />
        </VolumeIcon>
        <RangeInput
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={crowd.volume}
          onChange={crowd.onChange}
          aria-label="Crowd volume"
        />
      </VolumeRow>
    )}
  </>
);

export default VolumeControls;
