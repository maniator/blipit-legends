import type { PlayScript } from "./types";

const contacts = new WeakMap<PlayScript, number>();

/** When the bat meets the ball, or Infinity. A bat that drops makes a sound too. */
export const contactOf = (script: PlayScript): number => {
  let at = contacts.get(script);
  if (at === undefined) {
    const hit = script.cues.find(
      (cue) => cue.kind === "sound" && cue.sound.startsWith("bat_") && cue.sound !== "bat_drop",
    );
    contacts.set(script, (at = hit ? hit.t : Infinity));
  }
  return at;
};
