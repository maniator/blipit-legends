import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";

import { level, takeMic } from "./microphone";
import { preparedDurationMs, prepareNeuralLine } from "./neural";
import type { Walkup } from "./walkup";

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

/** Web Speech has no duration. Leave room for a cold device voice (over
 * two seconds on Windows), then reserve the reading and its final consonant.
 * Short entrances give the player the entire slot. */
function deviceWalkup(line: Walkup, entranceMs: number) {
  for (const text of [line.text, line.name + "."]) {
    const readingMs = Math.max(1400, text.split(/\s+/).length * 500, text.length * 80);
    const startMs = entranceMs - readingMs - 120;
    if (startMs >= 2200) return { text, startMs };
  }
}

export function introduce(line: Walkup, entranceMs: number, finish: () => void) {
  takeMic({ ...paLine(line.text), finish, devicePA: deviceWalkup(line, entranceMs) });
}
