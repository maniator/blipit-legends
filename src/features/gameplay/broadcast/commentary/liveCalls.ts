import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";

import { prepareNeuralLine } from "./neural";
import { type FlightCall, flightText } from "./performance";
import { availableLocalFlight } from "./voiceBank";

/** Prepare short reads without scheduling them. Only the renderer can
 * release one, after the associated movement is on screen. */
export function prepareLiveReads({ before, outcome }: SimulationEvent) {
  const lines: FlightCall[] = [];
  if (outcome.kind === "steal" || outcome.kind === "caught-stealing")
    lines.push(outcome.targetBase === 3 ? "triesThird" : "runnerGoes");
  else if (before.inning >= 7 && Math.abs(before.score[0] - before.score[1]) <= 1) {
    if (outcome.kind === "flyout" && before.outs < 2 && before.baseLayout[2]) {
      lines.push("tagUp");
    } else if ("contact" in outcome && outcome.contact === "ground") {
      lines.push("through");
      if (before.baseLayout[1] || before.baseLayout[2]) lines.push("comingHome");
    }
  }
  const clear = lines
    .filter((key) => !availableLocalFlight(key))
    .map((key) => prepareNeuralLine({ role: "lead", energy: "excited", text: flightText[key] }));
  return () => {
    for (const discard of clear) discard();
  };
}
