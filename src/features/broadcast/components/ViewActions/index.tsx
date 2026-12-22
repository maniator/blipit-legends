import * as React from "react";

import Icon from "../Icon";
import type { FloatingControls, FullscreenControls } from "../props";
import { IconButton } from "../shared.styles";
import { Actions, Label } from "./styles";

type Props = {
  fullscreen: FullscreenControls;
  floating: FloatingControls | null;
  /** The controls bar beside these has an extra button. */
  crowded: boolean;
  /** A panel or decision takes the right side. */
  panelOpen: boolean;
};

/** Ways to watch: the whole screen, or a small window over other tabs and apps. */
const ViewActions: React.FunctionComponent<Props> = ({
  fullscreen,
  floating,
  crowded,
  panelOpen,
}) => (
  <Actions
    $aside={crowded && panelOpen}
    role="group"
    aria-label="View"
    data-testid="broadcast-view-actions"
  >
    {floating && (
      <IconButton
        type="button"
        onClick={floating.onToggle}
        aria-pressed={floating.active}
        title="Picture-in-Picture: keep watching in a small floating window"
      >
        <Icon name="float" />
        <Label $brief={crowded}>Pop out</Label>
      </IconButton>
    )}
    <IconButton
      type="button"
      onClick={fullscreen.onToggle}
      title={fullscreen.active ? "Leave full screen" : "Fill the screen"}
    >
      <Icon name={fullscreen.active ? "shrink" : "expand"} />
      <Label $brief={crowded}>{fullscreen.active ? "Exit full screen" : "Full screen"}</Label>
    </IconButton>
  </Actions>
);

export default ViewActions;
