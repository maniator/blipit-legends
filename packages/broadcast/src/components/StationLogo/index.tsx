import * as React from "react";

import { Mark } from "./styles";

type Props = {
  /** On upright phones the view buttons take this corner while they show. */
  cornerFree: boolean;
};

/** The channel's own mark in the corner of the picture, as a television station has. */
const StationLogo: React.FunctionComponent<Props> = ({ cornerFree }) => (
  <Mark
    src="/images/logo-mark-white.svg"
    alt=""
    draggable={false}
    $cornerFree={cornerFree}
    data-testid="station-logo"
  />
);

export default StationLogo;
