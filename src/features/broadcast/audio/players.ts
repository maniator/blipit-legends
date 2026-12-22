import type { ActorRole, PlayerCall } from "@feat/broadcast/timeline/types";

import type { ClipName } from "./clips";

/** Four men share the field: one for the outfield, one at short, one for the other infielders. */
export type PlayerVoice = "outfield" | "infield" | "short" | "catcher";

const VOICES: Partial<Record<ActorRole, PlayerVoice>> = {
  LF: "outfield",
  CF: "outfield",
  RF: "outfield",
  P: "infield",
  "1B": "infield",
  "2B": "infield",
  "3B": "infield",
  SS: "short",
  C: "catcher",
};

const TAKES: Record<PlayerVoice, Partial<Record<PlayerCall, readonly ClipName[]>>> = {
  outfield: { mine: ["call_outfield_got", "call_outfield_mine"], yours: ["call_outfield_yours"] },
  infield: { mine: ["call_infield_got", "call_infield_mine"], yours: ["call_infield_yours"] },
  short: {
    mine: ["call_short_got", "call_short_mine"],
    yours: ["call_short_yours"],
    going: ["call_short_going"],
  },
  catcher: { mine: ["call_catcher_got"], one: ["call_catcher_one"], two: ["call_catcher_two"] },
};

export const voiceOf = (by: ActorRole): PlayerVoice | null => VOICES[by] ?? null;

/** Empty when this player has no recording of it, and then nothing is heard. */
export const takesOf = (call: PlayerCall, by: ActorRole): readonly ClipName[] => {
  const voice = voiceOf(by);
  return (voice && TAKES[voice][call]) ?? [];
};
