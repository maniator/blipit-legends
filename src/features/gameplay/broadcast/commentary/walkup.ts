import { level, studioVoice, takeMic } from "./microphone";
import { prepareNeuralLine } from "./neural";
import { cleanName, validName } from "./pronunciation";
import { availableClip } from "./voiceBank";

/** A slot here is the one-based batting order. It is never a uniform number. */
function introduction(name?: string, slot?: number) {
  const cleaned = cleanName(name ?? "");
  const named = validName(cleaned);
  const position = slot && Number.isInteger(slot) && slot >= 1 && slot <= 9 ? slot : undefined;
  const hitter = named ? cleaned : position ? `The number ${position} hitter` : undefined;
  const text = hitter ? `Now batting. ${hitter}.` : "Now batting.";
  const line = { role: "lead", energy: "normal", text } as const;
  return { line, position };
}

let release: (() => void) | undefined;

export function discardWalkup() {
  release?.();
  release = undefined;
}

/** A change to the upcoming lineup invalidates only that pending reading. */
export function prepareWalkup(name?: string, slot?: number) {
  discardWalkup();
  if (document.hidden || !level("lead") || !studioVoice("lead")) return () => {};
  const cancel = prepareNeuralLine(introduction(name, slot).line);
  release = cancel;
  return () => {
    if (release === cancel) discardWalkup();
  };
}

export function introduce(name: string | undefined, slot: number | undefined, finish: () => void) {
  const { line, position } = introduction(name, slot);
  // A prepared name has priority. If it misses its deadline, stay in
  // the studio booth. Explicitly chosen device voices still get the name.
  const clip = (position && availableClip(`batting${position}`)) || availableClip("nowBatting");
  takeMic({ ...line, pa: true, clip, finish });
}
