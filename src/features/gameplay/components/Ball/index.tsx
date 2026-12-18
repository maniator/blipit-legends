import * as React from "react";

import { useGameContext, useSimulationEvent } from "@feat/gameplay/context/index";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";

import { hitDistances } from "./constants";
import { Baseball } from "./styles";

const HIT_TYPES: Partial<Record<SimulationOutcome["kind"], Hit>> = {
  single: Hit.Single,
  double: Hit.Double,
  triple: Hit.Triple,
  "home-run": Hit.Homerun,
};

const Ball: React.FunctionComponent = () => {
  const { pitchKey, gameInstanceId } = useGameContext();
  const event = useSimulationEvent();
  // A mounted Classic viewer starts settled. Never replay the last pitch merely
  // because a user switched from 3D or restored a save. Only new physical events
  // animate; substitutions, shifts and steals do not create a fictional pitch.
  const initialSequence = React.useRef(event?.sequence);
  const outcome = event?.outcome;
  const active = Boolean(
    event &&
    outcome &&
    event.sequence !== initialSequence.current &&
    event.after.gameInstanceId === gameInstanceId &&
    event.after.pitchKey === pitchKey &&
    !["shift", "substitution", "steal", "caught-stealing"].includes(outcome.kind) &&
    !(outcome.kind === "walk" && outcome.intentional),
  );
  const hit = outcome ? HIT_TYPES[outcome.kind] : undefined;
  const dist = hit !== undefined ? hitDistances[hit] : 0;
  return (
    <Baseball
      key={event?.sequence ?? pitchKey}
      $active={active}
      $isHit={dist > 0}
      $dist={dist}
      aria-hidden="true"
      data-animation-active={active}
    />
  );
};

export default Ball;
