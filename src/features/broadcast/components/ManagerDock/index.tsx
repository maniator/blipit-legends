import * as React from "react";

import DecisionPanel from "@feat/gameplay/components/DecisionPanel";
import ManagerDecisionValuesPanel from "@feat/gameplay/components/GameControls/ManagerDecisionValuesPanel";
import ManagerModeControls from "@feat/gameplay/components/GameControls/ManagerModeControls";
import { useGameContext } from "@feat/gameplay/context/index";

import type { ManagerControls } from "../props";
import { SrOnly } from "../shared.styles";
import { useOutOfSight } from "../useOutOfSight";
import { DecisionRegion, ManagerScope } from "./styles";

/** Manager Mode switches, substitutions and tuning, exactly as in Classic. */
export const ManagerPanel: React.FunctionComponent<{
  manager: ManagerControls;
  onSubstituted?: () => void;
}> = ({ manager, onSubstituted }) => (
  <ManagerScope data-testid="broadcast-manager-panel">
    {manager.controls && (
      <ManagerModeControls {...manager.controls} onSubstituted={onSubstituted} />
    )}
    <ManagerDecisionValuesPanel {...manager.tuning} />
  </ManagerScope>
);

type DecisionDockProps = {
  controls: NonNullable<ManagerControls["controls"]>;
  countdownPaused: boolean;
  /** Small stages have room for one: the open panel takes the decision's place. */
  yields: boolean;
  /** The overlay's root, used to decide whether taking focus is polite. */
  overlayRef: React.RefObject<HTMLElement | null>;
};

/**
 * Brings Classic's decision prompt into the broadcast. It stays mounted for the whole managed
 * game because `DecisionPanel` also answers notification taps.
 */
export const DecisionDock: React.FunctionComponent<DecisionDockProps> = ({
  controls,
  countdownPaused,
  yields,
  overlayRef,
}) => {
  const { pendingDecision } = useGameContext();
  const regionRef = React.useRef<HTMLDivElement>(null);
  const waiting = pendingDecision !== null;
  // Nobody should lose a decision they could not see.
  const outOfSight = useOutOfSight(regionRef, waiting);

  // Decisions are timed, so keyboard users need to land on one at once, unless they are busy
  // elsewhere on the page. Focus goes back afterwards. A decision that comes back in front of the
  // panel takes it too.
  React.useEffect(() => {
    const region = regionRef.current;
    if (!waiting || !region) return;
    const previous = document.activeElement;
    const free = !previous || previous === document.body;
    if (!free && !overlayRef.current?.contains(previous)) return;
    region.focus({ preventScroll: true });
    return () => {
      const lost = !document.activeElement || document.activeElement === document.body;
      const inside = region.contains(document.activeElement);
      if ((lost || inside) && previous instanceof HTMLElement && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [waiting, yields, overlayRef]);

  return (
    <DecisionRegion
      ref={regionRef}
      $yields={yields}
      role="group"
      aria-label="Manager decision"
      tabIndex={waiting ? -1 : undefined}
    >
      <SrOnly role="alert">{waiting ? "Manager decision needed." : ""}</SrOnly>
      <ManagerScope>
        <DecisionPanel
          strategy={controls.strategy}
          countdownPaused={countdownPaused || outOfSight}
        />
      </ManagerScope>
    </DecisionRegion>
  );
};
