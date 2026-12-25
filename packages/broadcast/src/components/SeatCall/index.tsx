import * as React from "react";

import type { BroadcastGraphic, GraphicKind } from "../graphics/graphic";
import { Call } from "./styles";

const TOLD: readonly GraphicKind[] = ["play", "homerun", "roster"];

/** What just happened, in a few words, for someone in the stands without announcers. */
const SeatCall: React.FunctionComponent<{ graphic: BroadcastGraphic }> = ({ graphic }) =>
  TOLD.includes(graphic.kind) ? (
    <Call role="status" data-testid="seat-call">
      <strong>{graphic.title}</strong>
      {graphic.detail && ` ${graphic.detail}`}
    </Call>
  ) : null;

export default SeatCall;
