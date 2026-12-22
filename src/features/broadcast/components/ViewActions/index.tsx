import * as React from "react";

import Icon from "../Icon";
import type { FloatingControls, FullscreenControls } from "../props";
import { IconButton } from "../shared.styles";
import { Actions, Label, WideLabel } from "./styles";

type Props = {
  /** Null during a replay, which leaves room for little else. */
  fullscreen: FullscreenControls | null;
  floating: FloatingControls | null;
  /** Null while a manager decision is waiting: nothing may cover one. */
  onPhoto: (() => void) | null;
  photoRef: React.Ref<HTMLButtonElement>;
};

/** Ways to watch: the whole screen, a small window over other tabs and apps, or a photo. */
const ViewActions: React.FunctionComponent<Props> = ({
  fullscreen,
  floating,
  onPhoto,
  photoRef,
}) => (
  <Actions role="group" aria-label="View" data-testid="broadcast-view-actions">
    <IconButton
      ref={photoRef}
      type="button"
      onClick={onPhoto ?? undefined}
      disabled={!onPhoto}
      aria-label="Take a photo"
      title="Freeze this moment and take a photo"
    >
      <Icon name="camera" />
      <WideLabel>Photo</WideLabel>
    </IconButton>
    {floating && (
      <IconButton
        type="button"
        onClick={floating.onToggle}
        aria-pressed={floating.active}
        title="Picture-in-Picture: keep watching in a small floating window"
      >
        <Icon name="float" />
        <Label>Pop out</Label>
      </IconButton>
    )}
    {fullscreen && (
      <IconButton
        type="button"
        onClick={fullscreen.onToggle}
        title={fullscreen.active ? "Leave full screen" : "Fill the screen"}
      >
        <Icon name={fullscreen.active ? "shrink" : "expand"} />
        <Label>{fullscreen.active ? "Exit full screen" : "Full screen"}</Label>
      </IconButton>
    )}
  </Actions>
);

export default ViewActions;
