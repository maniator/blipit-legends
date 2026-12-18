import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";

import { level, takeMic } from "./microphone";
import { preparedDurationMs, prepareNeuralLine } from "./neural";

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

export function walkupDurationMs(text: string) {
  return preparedDurationMs(paLine(text));
}

export function introduce(text: string, finish: () => void, preparedOnly = false) {
  takeMic({ ...paLine(text), finish, preparedOnly });
}
