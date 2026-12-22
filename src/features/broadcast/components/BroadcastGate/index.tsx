import * as React from "react";

import { whyFailed } from "@feat/broadcast/downloadProblem";
import { fetchCode } from "@feat/broadcast/offline/fetchCode";

import type BroadcastStage from "../BroadcastStage";

type Stage = typeof BroadcastStage;
type Props = React.ComponentProps<Stage>;

/**
 * Downloads the 3D view when it is first asked for. Unlike `React.lazy`, a failed download is
 * reported and can be tried again, so someone offline keeps their game in Classic.
 */
const BroadcastGate: React.FunctionComponent<Props> = (props) => {
  const [Loaded, setLoaded] = React.useState<Stage | null>(null);
  const report = React.useRef(props.onUnavailable);
  React.useEffect(() => {
    report.current = props.onUnavailable;
  });
  React.useEffect(() => {
    let wanted = true;
    fetchCode()
      .then(() => import("../BroadcastStage"))
      .then(
        (module) => wanted && setLoaded(() => module.default),
        (error: unknown) => wanted && report.current(whyFailed(error)),
      );
    return () => {
      wanted = false;
    };
  }, []);
  return Loaded ? <Loaded {...props} /> : null;
};

export default BroadcastGate;
