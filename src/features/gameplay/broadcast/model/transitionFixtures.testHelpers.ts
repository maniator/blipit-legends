import type { State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";

import { createBroadcastSnapshot, createFieldTransition, deriveBroadcastPlay } from "./index";

const lineup = (team: string) => Array.from({ length: 9 }, (_, i) => team + i);
export const game: State = {
  ...createFreshGameState(["away", "home"]),
  gameInstanceId: "presentation",
  lineupOrder: [lineup("a"), lineup("h")],
  rosterPitchers: [
    ["starterA", "reliefA"],
    ["starterH", "reliefH"],
  ],
  lineupPositions: [[], ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"]],
};

export const strikeout = { kind: "strikeout", swung: true, pitchType: "slider" } as const;

export function event(before: State, after: State, outcome: SimulationOutcome = strikeout) {
  const snapshot = createBroadcastSnapshot(after, [], { before, after, outcome, sequence: 1 });
  return deriveBroadcastPlay(createBroadcastSnapshot(before), snapshot)!;
}

export function sequence(before: State, after: State, outcome: SimulationOutcome = strikeout) {
  const play = event(before, after, outcome);
  return createFieldTransition(play.after, play)!;
}
