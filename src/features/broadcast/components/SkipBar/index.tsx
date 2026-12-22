import * as React from "react";

import { QuietButton } from "../shared.styles";
import { Bar, Message } from "./styles";

/** Takes the playback controls' place while plays are passed over. */
const SkipBar: React.FunctionComponent<{ onStop: () => void }> = ({ onStop }) => (
  <Bar role="group" aria-label="Skipping ahead" data-testid="skip-bar">
    <Message role="status">Skipping to the next big moment…</Message>
    <QuietButton type="button" onClick={onStop}>
      Stop here
    </QuietButton>
  </Bar>
);

export default SkipBar;
