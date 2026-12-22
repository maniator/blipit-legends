import * as React from "react";

import { useOutOfSight } from "@feat/broadcast/components/useOutOfSight";
import { type Strategy, useGameContext } from "@feat/gameplay/context/index";

import { DecisionArea, DecisionSheet } from "./styles";

const DecisionPanel = React.lazy(() => import("@feat/gameplay/components/DecisionPanel"));

type Props = { strategy: Strategy; paused: boolean };

/** The manager's decision in the Classic view. */
const ClassicDecision: React.FunctionComponent<Props> = ({ strategy, paused }) => {
  const { pendingDecision } = useGameContext();
  const sheetRef = React.useRef<HTMLDivElement>(null);
  // Nobody should lose a decision they could not see, for example behind Help or Decision Tuning.
  const outOfSight = useOutOfSight(sheetRef, pendingDecision !== null);
  return (
    <React.Suspense fallback={null}>
      <DecisionArea>
        <DecisionSheet ref={sheetRef}>
          <DecisionPanel strategy={strategy} countdownPaused={paused || outOfSight} />
        </DecisionSheet>
      </DecisionArea>
    </React.Suspense>
  );
};

export default ClassicDecision;
