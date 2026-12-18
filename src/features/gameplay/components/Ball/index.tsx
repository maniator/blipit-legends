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
  walk: Hit.Walk,
};

const Ball: React.FunctionComponent = () => {
  const { hitType, pitchKey, gameInstanceId } = useGameContext();
  const event = useSimulationEvent();
  // Restored/legacy states still have the original authoritative hitType. A live
  // physical event uses the same typed result as 3D, not the narration string.
  const result =
    event &&
    event.after.gameInstanceId === gameInstanceId &&
    event.after.pitchKey === pitchKey &&
    !["shift", "substitution"].includes(event.outcome.kind)
      ? HIT_TYPES[event.outcome.kind]
      : hitType;
  const isHit = result !== undefined && result !== Hit.Walk;
  const dist = isHit ? hitDistances[result!] : 0;

  // key={pitchKey} forces a remount on every pitch, restarting the animation cleanly.
  return <Baseball key={pitchKey ?? 0} $isHit={isHit} $dist={dist} />;
};

export default Ball;
