import * as React from "react";

import { Mark } from "./styles";

type Props = {
  /** The view buttons are out of the corner that they share with the logo on upright phones. */
  controlsIdle: boolean;
};

/** The channel's own mark in the corner of the picture, as a television station has. */
const StationLogo: React.FunctionComponent<Props> = ({ controlsIdle }) => (
  <Mark
    src="/images/logo-mark-white.svg"
    alt=""
    draggable={false}
    $cornerFree={controlsIdle}
    data-testid="station-logo"
  />
);

export default StationLogo;
