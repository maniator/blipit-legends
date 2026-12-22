import * as React from "react";

import { openVisit, visitFailed } from "@feat/broadcast/analytics/visit";
import { failureReason, whyFailed } from "@feat/broadcast/downloadProblem";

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
    const leave = openVisit();
    import("../BroadcastStage").then(
      (module) => wanted && setLoaded(() => module.default),
      (error: unknown) => {
        if (!wanted) return;
        visitFailed(failureReason(error));
        report.current(whyFailed(error));
      },
    );
    return () => {
      wanted = false;
      leave();
    };
  }, []);
  return Loaded ? <Loaded {...props} /> : null;
};

export default BroadcastGate;
