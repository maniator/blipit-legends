import * as React from "react";

import { Muted } from "./styles";

/** The number on a player's shirt, for in front of their name. Nothing when it isn't known. */
const ShirtNumber: React.FunctionComponent<{ value?: number }> = ({ value }) =>
  value === undefined ? null : (
    <>
      <Muted data-testid="shirt-number">{value}</Muted>{" "}
    </>
  );

export default ShirtNumber;
