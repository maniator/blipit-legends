import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  resolveGameMatchup,
  resolveGamePlayer,
  resolveGameSlotPosition,
} from "@feat/gameplay/context/rosterSelectors";
import { POSITION_NAMES } from "@shared/utils/roster";

import type { TeamWithRoster } from "@storage/types";

import { level, takeMic } from "./microphone";
import { prepareNeuralLine } from "./neural";
import { cleanName, spokenName, validName } from "./pronunciation";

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
  const name = cleanName(player.name ?? "");
  if (
    !validName(name) ||
    name === batterId ||
    /^(?:(?:away |home )?player(?: \d+)?|unknown(?: player)?|starting pitcher)$/i.test(name) ||
    Object.values(POSITION_NAMES).includes(name)
  )
    return;
  const spoken = spokenName(name, readings);
  if (!validName(spoken)) return;
  const slot = state.batterIndex[side];
  const code = resolveGameSlotPosition(state, side, slot, roster, batterId);
  const position =
    !pinch && code && Object.hasOwn(POSITION_NAMES, code)
      ? POSITION_NAMES[code].toLowerCase()
      : undefined;
  const jersey = player.jerseyNumber;
  const number =
    typeof jersey === "number" && Number.isInteger(jersey) && jersey >= 0 && jersey <= 99
      ? `number ${jersey}`
      : undefined;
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
  if (!text || document.hidden || !level("lead")) return () => {};
  const cancel = prepareNeuralLine(paLine(text));
  release = cancel;
  return () => {
    if (release === cancel) discardWalkup();
  };
}

export function introduce(text: string, finish: () => void) {
  takeMic({ ...paLine(text), finish });
}
