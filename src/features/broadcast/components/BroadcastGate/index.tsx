import * as React from "react";

import { openVisit, visitFailed } from "@feat/broadcast/analytics/visit";
import { failureReason, whyFailed } from "@feat/broadcast/downloadProblem";
import { fetchCode } from "@feat/broadcast/offline/fetchCode";

import type BroadcastStage from "../BroadcastStage";
import { useBroadcastSettings } from "../settings";
import { useSavedLooks } from "./useSavedLooks";

type Stage = typeof BroadcastStage;
type Props = Omit<React.ComponentProps<Stage>, "savedLooks"> & {
  /** Ids of the two teams. */
  teams: readonly [string, string];
  /** Ids of everyone on each side of this game. */
  players?: readonly [readonly string[], readonly string[]];
};

/** Reports a crash of the 3D view and passes it on to whoever handles it. */
class ReportCrash extends React.Component<
  React.PropsWithChildren,
  { crash: { error: unknown } | null; reported: boolean }
> {
  state = { crash: null as { error: unknown } | null, reported: false };
  static getDerivedStateFromError = (error: unknown) => ({ crash: { error } });
  componentDidCatch(error: unknown): void {
    visitFailed(failureReason(error));
    this.setState({ reported: true });
  }
  render(): React.ReactNode {
    const { crash, reported } = this.state;
    // Throwing before the report went out would skip it.
    if (crash && reported) throw crash.error;
    return crash ? null : this.props.children;
  }
}

/**
 * Downloads the 3D view when it is first asked for. Unlike `React.lazy`, a failed download is
 * reported and can be tried again, so someone offline keeps their game in Classic.
 */
const BroadcastGate: React.FunctionComponent<Props> = ({ teams, players, ...props }) => {
  const savedLooks = useSavedLooks(teams, players);
  const [Loaded, setLoaded] = React.useState<Stage | null>(null);
  const [{ watching }] = useBroadcastSettings();
  // Whoever turns the picture on later gets its code then.
  const picture = React.useRef(watching !== "radio");
  const report = React.useRef(props.onUnavailable);
  React.useEffect(() => {
    report.current = props.onUnavailable;
  });
  React.useEffect(() => {
    let wanted = true;
    const leave = openVisit();
    fetchCode({ picture: picture.current })
      .then(() => import("../BroadcastStage"))
      .then(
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
  if (!Loaded || !savedLooks) return null;
  return (
    <ReportCrash>
      <Loaded {...props} savedLooks={savedLooks} />
    </ReportCrash>
  );
};

export default BroadcastGate;
