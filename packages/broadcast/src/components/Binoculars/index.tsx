import * as React from "react";

import type { SeatView } from "@blipit/scene3d/renderer/seat/SeatView";

import { Eyepiece } from "./styles";

type Props = { view: Pick<SeatView, "subscribe" | "binoculars"> };

/** The round edge of the picture while a viewer in the stands holds up binoculars. */
const Binoculars: React.FunctionComponent<Props> = ({ view }) => {
  const raised = React.useSyncExternalStore(view.subscribe, view.binoculars);
  return raised ? <Eyepiece aria-hidden data-testid="binoculars" /> : null;
};

export default Binoculars;
