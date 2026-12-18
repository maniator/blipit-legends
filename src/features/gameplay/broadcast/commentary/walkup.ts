import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  resolveGameMatchup,
  resolveGamePlayer,
  resolveGameSlotPosition,
} from "@feat/gameplay/context/rosterSelectors";

import type { TeamWithRoster } from "@storage/types";

import { namedPlayer, positionName, rosterNumber } from "./identity";
import { level, takeMic } from "./microphone";
import { prepareNeuralLine } from "./neural";

/** A jersey must come from the roster. Neither the order nor the
 * generated costume number on a legacy rig identifies the player. */
export function walkupLine(
  state: State,
  teams: readonly (TeamWithRoster | null)[],
  readings?: ReadonlyMap<string, string>,
  pinch = false,
) {
  if (state.gameOver) return;
  const side = state.atBat;
  const { batterId } = resolveGameMatchup(state);
  const roster = teams.find((team) => team?.id === state.teams[side]);
  const player = resolveGamePlayer(state, side, batterId, roster);
  const spoken = namedPlayer(player.name, batterId, readings);
  if (!spoken) return;
  const slot = state.batterIndex[side];
  const code = resolveGameSlotPosition(state, side, slot, roster, batterId);
  const position = pinch ? undefined : positionName(code);
  const number = rosterNumber(player.jerseyNumber);
  const intro = pinch
    ? "Pinch hitting"
    : !state.outs && !state.baseLayout.some(Boolean) && !state.pitchKey
      ? "Leading off"
      : "Now batting";
  const details = state.inning % 2 ? [position, number] : [number, position];
  return [intro, ...details, spoken].filter(Boolean).join(", ") + ".";
}

const paLine = (text: string) => ({ role: "lead", energy: "normal", text, pa: true }) as const;

let release: (() => void) | undefined;

export function discardWalkup() {
  release?.();
  release = undefined;
}

/** A change to the upcoming lineup invalidates only that pending reading. */
export function prepareWalkup(text?: string) {
  discardWalkup();
  if (!text || broadcastHidden() || !level("lead")) return () => {};
  const cancel = prepareNeuralLine(paLine(text));
  release = cancel;
  return () => {
    if (release === cancel) discardWalkup();
  };
}

export function introduce(text: string, finish: () => void) {
  takeMic({ ...paLine(text), finish });
}
