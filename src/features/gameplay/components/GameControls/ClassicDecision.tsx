import * as React from "react";

import { useOutOfSight } from "@blipit/broadcast/components/useOutOfSight";
import { type Strategy, useGameContext } from "@feat/gameplay/context/index";

import { DecisionArea, DecisionSheet } from "./styles";

const DecisionPanel = React.lazy(() => import("@feat/gameplay/components/DecisionPanel"));

type Props = { strategy: Strategy; paused: boolean };

const DecisionInView: React.FunctionComponent<Props> = ({ strategy, paused }) => {
  const { pendingDecision } = useGameContext();
  const sheetRef = React.useRef<HTMLDivElement>(null);
  // Nobody should lose a decision they could not see, for example behind Help or Decision Tuning.
  const outOfSight = useOutOfSight(sheetRef, pendingDecision !== null);

  // The game waits for a decision that is out of sight, so show it rather than seem frozen.
  React.useEffect(() => {
    if (pendingDecision) sheetRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [pendingDecision]);

  return (
    <DecisionArea>
      <DecisionSheet ref={sheetRef}>
        <DecisionPanel strategy={strategy} countdownPaused={paused || outOfSight} />
      </DecisionSheet>
    </DecisionArea>
  );
};

/** The manager's decision in the Classic view. */
const ClassicDecision: React.FunctionComponent<Props> = (props) => (
  <React.Suspense fallback={null}>
    <DecisionInView {...props} />
  </React.Suspense>
);

export default ClassicDecision;
