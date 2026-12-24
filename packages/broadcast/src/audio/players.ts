import type { ActorRole, PlayerCall } from "@blipit/scene3d/timeline/types";
import type { PlayerVoice } from "@feat/broadcast/timeline/fieldCalls";
import { voiceOf } from "@feat/broadcast/timeline/fieldCalls";

import type { ClipName } from "./clips";

const TAKES: Record<PlayerVoice, Partial<Record<PlayerCall, readonly ClipName[]>>> = {
  outfield: { mine: ["call_outfield_got", "call_outfield_mine"], yours: ["call_outfield_yours"] },
  infield: { mine: ["call_infield_got", "call_infield_mine"], yours: ["call_infield_yours"] },
  short: {
    mine: ["call_short_got", "call_short_mine"],
    yours: ["call_short_yours"],
    going: ["call_short_going"],
  },
  catcher: { mine: ["call_catcher_got"], one: ["call_catcher_one"] },
};

/** Empty when this player has no recording of it, and then nothing is heard. */
export const takesOf = (call: PlayerCall, by: ActorRole): readonly ClipName[] => {
  const voice = voiceOf(by);
  return (voice && TAKES[voice][call]) ?? [];
};
