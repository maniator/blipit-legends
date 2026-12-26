import * as React from "react";

import { QuietButton } from "../shared.styles";
import { Bar } from "./styles";

type Props = {
  onReset: () => void;
  onLeave: () => void;
};

/** Ways out of a free camera that has wandered off. */
const FreeViewBar: React.FunctionComponent<Props> = ({ onReset, onLeave }) => (
  <Bar role="group" aria-label="Free view" data-testid="broadcast-free-view">
    <QuietButton type="button" onClick={onReset}>
      Reset view
    </QuietButton>
    <QuietButton type="button" onClick={onLeave}>
      Back to broadcast
    </QuietButton>
  </Bar>
);

export default FreeViewBar;
